// =====================================
// CONSTANTES Y CONFIGURACIÓN
// =====================================
const POKEAPI_BASE = 'https://pokeapi.co/api/v2';
const TOTAL_POKEMON = 999;
const BATCH_SIZE = 50; // Procesar en lotes para mejor rendimiento

// =====================================
// ESTADO DE LA APLICACIÓN
// =====================================
let allPokemonData = [];
let allTypes = [];

// =====================================
// ELEMENTOS DEL DOM
// =====================================
const searchInput = document.getElementById('searchInput');
const typeFilter = document.getElementById('typeFilter');
const notOperator = document.getElementById('notOperator');
const resetBtn = document.getElementById('resetBtn');
const pokemonGrid = document.getElementById('pokemonGrid');
const loadingState = document.getElementById('loadingState');
const errorState = document.getElementById('errorState');
const resultsInfo = document.getElementById('resultsInfo');
const emptyState = document.getElementById('emptyState');
const resultCount = document.getElementById('resultCount');
const totalCount = document.getElementById('totalCount');
const retryBtn = document.getElementById('retryBtn');
const errorMessage = document.getElementById('errorMessage');

// =====================================
// FUNCIONES DE API
// =====================================

/**
 * Valida la conexión a internet
 */
async function checkInternetConnection() {
    try {
        const response = await fetch(`${POKEAPI_BASE}/pokemon/1`, {
            method: 'HEAD',
            mode: 'no-cors'
        });
        return true;
    } catch (error) {
        return false;
    }
}

/**
 * Obtiene la lista de Pokémon de la API con paginación
 */
async function fetchPokemonList() {
    try {
        const url = `${POKEAPI_BASE}/pokemon?limit=${TOTAL_POKEMON}&offset=0`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`Error de red: ${response.status}`);
        }
        
        const data = await response.json();
        return data.results;
    } catch (error) {
        if (!navigator.onLine) {
            throw new Error('No hay conexión a internet. Por favor, verifica tu conexión de red y vuelve a intentar.');
        }
        throw new Error(`No se pudo cargar la lista de Pokémon. ${error.message}`);
    }
}

/**
 * Obtiene los tipos disponibles de la API
 */
async function fetchAllTypes() {
    try {
        const url = `${POKEAPI_BASE}/type`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`Error de red: ${response.status}`);
        }
        
        const data = await response.json();
        return data.results
            .map(type => ({
                name: type.name,
                displayName: capitalizeFirstLetter(type.name)
            }))
            .sort((a, b) => a.name.localeCompare(b.name));
    } catch (error) {
        if (!navigator.onLine) {
            throw new Error('No hay conexión a internet. Por favor, verifica tu conexión de red y vuelve a intentar.');
        }
        throw new Error(`No se pudo cargar los tipos: ${error.message}`);
    }
}

/**
 * Obtiene los detalles de un Pokémon (imagen y tipos)
 */
async function fetchPokemonDetails(url) {
    try {
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`Error al cargar detalles de Pokémon`);
        }
        
        const data = await response.json();
        
        return {
            id: data.id,
            name: data.name,
            image: data.sprites?.other?.['official-artwork']?.front_default || 
                   data.sprites?.front_default || 
                   'https://via.placeholder.com/140?text=No+Image',
            types: data.types.map(t => t.type.name)
        };
    } catch (error) {
        console.error(`Error fetchPokemonDetails:`, error);
        if (!navigator.onLine) {
            throw new Error('No hay conexión a internet. No se pueden cargar los detalles de los Pokémon.');
        }
        return null;
    }
}

/**
 * Carga todos los Pokémon con sus detalles en lotes
 */
async function loadAllPokemon(pokemonList) {
    const totalBatches = Math.ceil(pokemonList.length / BATCH_SIZE);
    let errorCount = 0;
    
    for (let i = 0; i < totalBatches; i++) {
        const start = i * BATCH_SIZE;
        const end = Math.min(start + BATCH_SIZE, pokemonList.length);
        const batch = pokemonList.slice(start, end);
        
        // Procesar el lote en paralelo
        const detailsPromises = batch.map(pokemon => fetchPokemonDetails(pokemon.url));
        const details = await Promise.all(detailsPromises);
        
        // Agregar detalles válidos al array
        details.forEach(detail => {
            if (detail) {
                allPokemonData.push(detail);
            } else {
                errorCount++;
            }
        });
        
        // Actualizar progreso de carga
        updateLoadingProgress((i + 1) / totalBatches);
    }
    
    // Si hay muchos errores de conexión, lanzar error
    if (errorCount > pokemonList.length * 0.5) {
        throw new Error('No hay conexión a internet. No se pudieron cargar los detalles de los Pokémon.');
    }
    
    // Ordenar por ID
    allPokemonData.sort((a, b) => a.id - b.id);
}

/**
 * Actualiza el indicador de progreso de carga
 */
function updateLoadingProgress(progress) {
    const percentage = Math.round(progress * 100);
    const loadingText = loadingState.querySelector('p');
    if (loadingText) {
        loadingText.textContent = `Cargando Pokémon... ${percentage}%`;
    }
}

// =====================================
// FUNCIONES DE FILTRADO
// =====================================

/**
 * Aplica todos los filtros al array de Pokémon
 */
function applyFilters(pokemonData) {
    const searchText = searchInput.value.toLowerCase().trim();
    const selectedTypes = Array.from(typeFilter.selectedOptions)
        .map(option => option.value)
        .filter(value => value !== '');
    const isNOT = notOperator.checked;
    
    return pokemonData.filter(pokemon => {
        // Filtro de búsqueda (nombre o número)
        const matchesSearch = searchText === '' || 
                             pokemon.name.toLowerCase().includes(searchText) ||
                             pokemon.id.toString().includes(searchText);
        
        // Filtro de tipos
        let matchesType = selectedTypes.length === 0;
        
        if (selectedTypes.length > 0) {
            matchesType = selectedTypes.some(selectedType => 
                pokemon.types.includes(selectedType)
            );
        }
        
        // Aplicar lógica NOT (exclusión)
        if (isNOT) {
            // Si hay búsqueda de texto, excluir Pokémon que coincidan
            if (searchText !== '' && matchesSearch) {
                return false;
            }
            
            // Si hay filtro de tipos, excluir Pokémon con esos tipos
            if (selectedTypes.length > 0 && matchesType) {
                return false;
            }
            
            // Si no hay filtros, mostrar todos (lógica OR con NOT vacío)
            return true;
        } else {
            // Modo normal (inclusivo): ambos deben coincidir si existen
            if (searchText !== '' && !matchesSearch) {
                return false;
            }
            
            if (selectedTypes.length > 0 && !matchesType) {
                return false;
            }
            
            return true;
        }
    });
}

// =====================================
// FUNCIONES DE RENDERIZADO
// =====================================

/**
 * Crea una tarjeta de Pokémon
 */
function createPokemonCard(pokemon) {
    const card = document.createElement('div');
    card.className = 'pokemon-card';
    
    const idFormatted = String(pokemon.id).padStart(3, '0');
    const typesHTML = pokemon.types
        .map(type => `<span class="type-badge ${type.toLowerCase()}">${capitalizeFirstLetter(type)}</span>`)
        .join('');
    
    card.innerHTML = `
        <div class="pokemon-image-container">
            <img src="${pokemon.image}" alt="${pokemon.name}" class="pokemon-image" 
                 onerror="this.src='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22140%22 height=%22140%22%3E%3Crect fill=%22%23ddd%22 width=%22140%22 height=%22140%22/%3E%3C/svg%3E'">
        </div>
        <div class="pokemon-id">#${idFormatted}</div>
        <div class="pokemon-name">${capitalizeFirstLetter(pokemon.name)}</div>
        <div class="pokemon-types">${typesHTML}</div>
    `;
    
    return card;
}

/**
 * Renderiza el grid de Pokémon
 */
function renderPokemonGrid(filteredPokemon) {
    pokemonGrid.innerHTML = '';
    
    if (filteredPokemon.length === 0) {
        // Mostrar estado vacío
        emptyState.classList.remove('hidden');
        resultsInfo.classList.add('hidden');
        pokemonGrid.classList.add('hidden');
        return;
    }
    
    // Mostrar grid
    pokemonGrid.classList.remove('hidden');
    emptyState.classList.add('hidden');
    resultsInfo.classList.remove('hidden');
    
    filteredPokemon.forEach(pokemon => {
        const card = createPokemonCard(pokemon);
        pokemonGrid.appendChild(card);
    });
    
    // Actualizar conteos
    resultCount.textContent = filteredPokemon.length;
    totalCount.textContent = allPokemonData.length;
}

/**
 * Renderiza los tipos en el selector
 */
function populateTypeFilter() {
    allTypes.forEach(type => {
        const option = document.createElement('option');
        option.value = type.name;
        option.textContent = type.displayName;
        typeFilter.appendChild(option);
    });
}

// =====================================
// EVENT LISTENERS
// =====================================

/**
 * Evento para búsqueda en tiempo real
 */
searchInput.addEventListener('input', () => {
    const filtered = applyFilters(allPokemonData);
    renderPokemonGrid(filtered);
});

/**
 * Evento para cambio en filtro de tipos
 */
typeFilter.addEventListener('change', () => {
    const filtered = applyFilters(allPokemonData);
    renderPokemonGrid(filtered);
});

/**
 * Evento para cambio en operador NOT
 */
notOperator.addEventListener('change', () => {
    const filtered = applyFilters(allPokemonData);
    renderPokemonGrid(filtered);
});

/**
 * Evento para reiniciar filtros
 */
resetBtn.addEventListener('click', () => {
    searchInput.value = '';
    typeFilter.value = '';
    notOperator.checked = false;
    
    renderPokemonGrid(allPokemonData);
    searchInput.focus();
});

/**
 * Evento para reintentar después de error
 */
retryBtn.addEventListener('click', () => {
    // Resetear datos
    allPokemonData = [];
    allTypes = [];
    initializeApp();
});

/**
 * Escuchar cambios de conectividad
 */
window.addEventListener('online', () => {
    console.log('Conexión a internet restaurada');
    if (allPokemonData.length === 0 && errorState.classList.contains('hidden') === false) {
        initializeApp();
    }
});

window.addEventListener('offline', () => {
    console.log('Conexión a internet perdida');
    showError('❌ Conexión a internet perdida.\n\nTus cambios se sincronizarán cuando se restaure la conexión.');
});

// =====================================
// FUNCIONES AUXILIARES
// =====================================

/**
 * Capitaliza la primera letra de una palabra
 */
function capitalizeFirstLetter(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Muestra/oculta estados
 */
function showLoading() {
    loadingState.classList.remove('hidden');
    errorState.classList.add('hidden');
    pokemonGrid.classList.add('hidden');
    resultsInfo.classList.add('hidden');
    emptyState.classList.add('hidden');
}

function showError(message) {
    errorMessage.textContent = message;
    errorState.classList.remove('hidden');
    loadingState.classList.add('hidden');
    pokemonGrid.classList.add('hidden');
    resultsInfo.classList.add('hidden');
    emptyState.classList.add('hidden');
}

function showResults() {
    loadingState.classList.add('hidden');
    errorState.classList.add('hidden');
    pokemonGrid.classList.remove('hidden');
    resultsInfo.classList.remove('hidden');
}

// =====================================
// INICIALIZACIÓN
// =====================================

/**
 * Inicializa la aplicación
 */
async function initializeApp() {
    try {
        showLoading();
        
        // Verificar conexión a internet
        if (!navigator.onLine) {
            throw new Error('X No hay conexión a internet.\n\nPor favor, verifica tu conexión de red e intenta de nuevo.');
        }
        
        // Cargar tipos
        const types = await fetchAllTypes();
        allTypes = types;
        populateTypeFilter();
        
        // Cargar lista de Pokémon
        const pokemonList = await fetchPokemonList();
        
        // Cargar detalles de todos los Pokémon
        await loadAllPokemon(pokemonList);
        
        // Validar que se cargaron datos
        if (allPokemonData.length === 0) {
            throw new Error('No se pudieron cargar los Pokémon. Por favor, verifica tu conexión a internet.');
        }
        
        // Mostrar resultados iniciales
        showResults();
        renderPokemonGrid(allPokemonData);
        
        totalCount.textContent = allPokemonData.length;
        resultCount.textContent = allPokemonData.length;
        
    } catch (error) {
        console.error('Error al inicializar:', error);
        const errorMsg = error.message || 'Ha ocurrido un error inesperado. Por favor, intenta más tarde.';
        showError(errorMsg);
    }
}

// =====================================
// EJECUTAR AL CARGAR EL DOCUMENTO
// =====================================
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeApp);
} else {
    initializeApp();
}
