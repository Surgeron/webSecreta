import {
    MAX_PLAYERS,
    MIN_IMPOSTORS,
    getMaxImpostorsForPlayers,
    getMinPlayersForImpostors,
    normalizeName,
    validateGameConfig,
} from '../core/rules.js';
import { pickUniformWord, startMatch } from '../core/game-engine.js';
import { getCachedCategories, loadCategories } from '../storage/words-repo.js';
import {
    getSavedConfig,
    getSavedPlayers,
    saveConfig,
    saveRecentPlayers,
    setState,
} from '../storage/game-store.js';
import { ICONS, countUniqueWords, escapeHtml } from './ui-helpers.js';

const ALL_CATEGORIES_VALUE = '__all__';

export function mount(container, { navigate }) {
    const maxConfigurableImpostors = getMaxImpostorsForPlayers(MAX_PLAYERS);
    const savedConfig = getSavedConfig();

    const state = {
        players: getSavedPlayers().slice(0, MAX_PLAYERS),
        categoryMode: savedConfig?.categoryMode === 'single' ? 'single' : 'all',
        categoryId: savedConfig?.categoryMode === 'single' ? (savedConfig?.categoryId ?? null) : null,
        impostorsConfigured: clampImpostors(savedConfig?.impostorsConfigured, maxConfigurableImpostors),
        categories: getCachedCategories(),
        isLoadingCategories: true,
        categoriesError: null,
        playerInputValue: '',
        playerError: null,
        startError: null,
    };

    let disposed = false;

    function clampImpostors(value, maxLimit) {
        const parsed = Math.floor(Number(value));
        if (!Number.isFinite(parsed) || parsed < MIN_IMPOSTORS) {
            return MIN_IMPOSTORS;
        }
        return Math.min(parsed, maxLimit);
    }

    function getSelectedCategoryObject() {
        if (state.categoryMode !== 'single' || !state.categoryId) {
            return null;
        }
        return state.categories.find((cat) => cat.id === state.categoryId) ?? null;
    }

    function getAvailableWordsCount() {
        if (state.categoryMode === 'all') {
            return countUniqueWords(state.categories);
        }
        const selected = getSelectedCategoryObject();
        return Array.isArray(selected?.words) ? selected.words.length : 0;
    }

    function getCategoryDisplayName() {
        if (state.categoryMode === 'all') {
            return 'Todas';
        }
        return getSelectedCategoryObject()?.name ?? 'Categoría';
    }

    function syncCategoryFallback() {
        if (state.categoryMode === 'single') {
            const exists = state.categories.some((cat) => cat.id === state.categoryId);
            if (!exists) {
                state.categoryMode = 'all';
                state.categoryId = null;
                saveConfig({
                    categoryMode: 'all',
                    categoryId: null,
                    impostorsConfigured: state.impostorsConfigured,
                });
            }
        }
    }

    async function fetchCategories() {
        state.isLoadingCategories = true;
        state.categoriesError = null;
        render();

        const result = await loadCategories();
        if (disposed) return;

        state.isLoadingCategories = false;
        state.categories = result.categories || [];
        state.categoriesError = result.success ? null : result.error;

        if (result.success) {
            syncCategoryFallback();
        }
        render();
    }

    function persistCurrentConfig() {
        saveConfig({
            categoryMode: state.categoryMode,
            categoryId: state.categoryId,
            impostorsConfigured: state.impostorsConfigured,
        });
    }

    function addPlayer({ keepFocus = false } = {}) {
        const input = container.querySelector('#playerNameInput');
        const rawValue = input ? input.value : state.playerInputValue;
        const name = normalizeName(rawValue);

        state.startError = null;

        if (!name) {
            state.playerError = 'Escribí un nombre antes de agregar.';
            render();
            if (keepFocus) container.querySelector('#playerNameInput')?.focus();
            return;
        }

        if (state.players.length >= MAX_PLAYERS) {
            state.playerError = `El máximo permitido es de ${MAX_PLAYERS} jugadores.`;
            render();
            return;
        }

        const duplicate = state.players.some(
            (existing) => existing.toLowerCase() === name.toLowerCase(),
        );
        if (duplicate) {
            state.playerError = `"${name}" ya está en la lista.`;
            render();
            if (keepFocus) container.querySelector('#playerNameInput')?.focus();
            return;
        }

        state.players = [...state.players, name];
        state.playerInputValue = '';
        state.playerError = null;
        saveRecentPlayers(state.players);
        render();

        if (keepFocus) {
            container.querySelector('#playerNameInput')?.focus();
        }
    }

    function removePlayer(index) {
        if (index < 0 || index >= state.players.length) return;
        state.players = state.players.filter((_, i) => i !== index);
        state.playerError = null;
        state.startError = null;
        saveRecentPlayers(state.players);
        render();
    }

    function clearPlayers() {
        state.players = [];
        state.playerError = null;
        state.startError = null;
        saveRecentPlayers(state.players);
        render();
    }

    function changeImpostors(delta) {
        const next = clampImpostors(
            state.impostorsConfigured + delta,
            maxConfigurableImpostors,
        );
        if (next === state.impostorsConfigured) return;

        state.impostorsConfigured = next;
        state.startError = null;
        persistCurrentConfig();
        render();
    }

    function handleStartGame() {
        if (state.isLoadingCategories && state.categories.length === 0) {
            return;
        }

        const wordSelection = pickUniformWord(state.categories, {
            categoryMode: state.categoryMode,
            categoryId: state.categoryId,
        });

        try {
            const matchState = startMatch({
                playerNames: state.players,
                config: {
                    categoryMode: state.categoryMode,
                    categoryId: state.categoryId,
                    categoryName: getCategoryDisplayName(),
                    impostorsConfigured: state.impostorsConfigured,
                },
                wordSelection,
            });

            saveRecentPlayers(state.players);
            persistCurrentConfig();
            setState(matchState);
            navigate('reveal');
        } catch (error) {
            state.startError = error.message || 'No se pudo iniciar la partida.';
            render();
        }
    }

    function render() {
        const totalAllWords = countUniqueWords(state.categories);
        const availableWords = getAvailableWordsCount();
        const hasWords = availableWords > 0;
        const minPlayersRequired = getMinPlayersForImpostors(state.impostorsConfigured);
        const missingPlayers = Math.max(0, minPlayersRequired - state.players.length);

        const validation = validateGameConfig({
            playerNames: state.players,
            impostorsConfigured: state.impostorsConfigured,
            hasWords,
        });

        const waitingFirstLoad = state.isLoadingCategories && state.categories.length === 0;
        const canStart = validation.valid && !waitingFirstLoad;

        const categoryOptionsHtml = state.categories.map((cat) => {
            const count = Array.isArray(cat.words) ? cat.words.length : 0;
            const selectedAttr = state.categoryMode === 'single' && state.categoryId === cat.id
                ? 'selected'
                : '';
            return `<option value="${escapeHtml(cat.id)}" ${selectedAttr}>${escapeHtml(cat.name)} (${count})</option>`;
        }).join('');

        const playersListHtml = state.players.length === 0
            ? `<div class="players-empty">Agregá al menos ${minPlayersRequired} jugadores para empezar.</div>`
            : state.players.map((playerName, index) => `
                <div class="player-row">
                    <span class="player-index">${String(index + 1).padStart(2, '0')}</span>
                    <span class="player-name">${escapeHtml(playerName)}</span>
                    <button
                        type="button"
                        class="btn-icon-app is-danger"
                        data-action="remove-player"
                        data-index="${index}"
                        aria-label="Quitar a ${escapeHtml(playerName)}"
                    >${ICONS.close}</button>
                </div>
            `).join('');

        const impLabel = state.impostorsConfigured === 1 ? 'impostor' : 'impostores';
        let impostorHintText;
        let impostorHintClass = 'config-hint';

        if (missingPlayers > 0) {
            const missLabel = missingPlayers === 1 ? 'falta 1' : `faltan ${missingPlayers}`;
            impostorHintText = `Para ${state.impostorsConfigured} ${impLabel} necesitás ${minPlayersRequired} jugadores (${missLabel}).`;
            impostorHintClass += ' is-warning';
        } else {
            impostorHintText = `Balance listo · mínimo ${minPlayersRequired} jugadores para ${state.impostorsConfigured} ${impLabel}.`;
            impostorHintClass += ' is-ready';
        }

        let validationHtml = '';
        if (waitingFirstLoad) {
            validationHtml = `<div class="app-alert app-alert-info">${ICONS.layers}<span>Cargando categorías desde Firebase...</span></div>`;
        } else if (validation.errors.length > 0) {
            validationHtml = validation.errors
                .map((err) => `<div class="app-alert app-alert-danger">${ICONS.alert}<span>${escapeHtml(err)}</span></div>`)
                .join('');
        } else {
            validationHtml = `<div class="app-alert app-alert-success">${ICONS.check}<span>Todo listo para repartir los roles.</span></div>`;
        }

        const currentSelectValue = state.categoryMode === 'single' && state.categoryId
            ? state.categoryId
            : ALL_CATEGORIES_VALUE;

        container.innerHTML = `
            <main class="screen-container">
                <header class="screen-header">
                    <div class="screen-header-left">
                        <button type="button" class="btn-app btn-ghost" data-action="back" aria-label="Volver al inicio">
                            ${ICONS.arrowLeft}
                            <span>Volver</span>
                        </button>
                        <h1 class="screen-title">Configurar partida</h1>
                    </div>
                </header>

                ${state.categoriesError ? `
                    <div class="app-alert app-alert-danger justify-content-between flex-wrap mb-3">
                        <span class="d-inline-flex align-items-center gap-2">${ICONS.alert}<span>${escapeHtml(state.categoriesError)}</span></span>
                        <button type="button" class="btn-app btn-ghost" data-action="retry-categories">
                            Reintentar
                        </button>
                    </div>
                ` : ''}

                <div class="config-layout">
                    <section class="app-card config-form-card stagger-item" style="--delay: 40ms;">
                        <div class="config-section">
                            <div class="config-label-row">
                                <div class="config-title-group">
                                    <span class="mono-tag">01 · Palabras</span>
                                    <label for="categorySelect" class="config-label">Categoría</label>
                                </div>
                                <button type="button" class="btn-link-subtle" data-action="go-words">
                                    Administrar banco
                                </button>
                            </div>

                            <select id="categorySelect" class="app-select">
                                <option value="${ALL_CATEGORIES_VALUE}" ${currentSelectValue === ALL_CATEGORIES_VALUE ? 'selected' : ''}>
                                    Todas las categorías (${totalAllWords})
                                </option>
                                ${categoryOptionsHtml}
                            </select>

                            <p class="config-hint">
                                ${state.categoryMode === 'all'
                                    ? 'Todas las palabras tienen la misma probabilidad y se oculta su categoría.'
                                    : 'La carta de los inocentes va a mostrar el nombre de esta categoría.'}
                            </p>
                        </div>

                        <div class="config-section">
                            <div class="config-title-group">
                                <span class="mono-tag">02 · Roles</span>
                                <span class="config-label">Cantidad de impostores</span>
                            </div>

                            <div class="impostor-stepper">
                                <button
                                    type="button"
                                    class="stepper-btn"
                                    data-action="impostors-dec"
                                    aria-label="Restar impostor"
                                    ${state.impostorsConfigured <= MIN_IMPOSTORS ? 'disabled' : ''}
                                >${ICONS.minus}</button>
                                <span class="stepper-value" aria-live="polite">${state.impostorsConfigured}</span>
                                <button
                                    type="button"
                                    class="stepper-btn"
                                    data-action="impostors-inc"
                                    aria-label="Sumar impostor"
                                    ${state.impostorsConfigured >= maxConfigurableImpostors ? 'disabled' : ''}
                                >${ICONS.plus}</button>
                            </div>

                            <p class="${impostorHintClass}">${escapeHtml(impostorHintText)}</p>
                        </div>

                        <div class="config-section">
                            <div class="config-label-row">
                                <div class="config-title-group">
                                    <span class="mono-tag">03 · Mesa</span>
                                    <label for="playerNameInput" class="config-label">
                                        Jugadores <span class="badge-soft badge-soft-cyan ms-1">${state.players.length}/${MAX_PLAYERS}</span>
                                    </label>
                                </div>
                                ${state.players.length > 0 ? `
                                    <button type="button" class="btn-link-subtle" data-action="clear-players">
                                        Limpiar lista
                                    </button>
                                ` : ''}
                            </div>

                            <div class="player-input-row">
                                <input
                                    type="text"
                                    id="playerNameInput"
                                    class="app-input"
                                    placeholder="Nombre del jugador"
                                    maxlength="20"
                                    value="${escapeHtml(state.playerInputValue)}"
                                    autocomplete="off"
                                >
                                <button type="button" class="btn-app btn-accent-cyan" data-action="add-player">
                                    ${ICONS.plus}
                                    <span>Agregar</span>
                                </button>
                            </div>

                            ${state.playerError ? `
                                <div class="app-alert app-alert-danger">${ICONS.alert}<span>${escapeHtml(state.playerError)}</span></div>
                            ` : ''}

                            <div class="players-list">
                                ${playersListHtml}
                            </div>
                        </div>
                    </section>

                    <aside class="app-card config-summary-card stagger-item" style="--delay: 90ms;">
                        <div class="config-summary-head">
                            <h2 class="config-summary-title">Resumen</h2>
                            <span class="status-dot ${canStart ? 'is-ready' : ''}" aria-hidden="true"></span>
                        </div>

                        <div class="config-summary-list">
                            <div class="config-summary-row">
                                <span class="text-muted-soft">Categoría</span>
                                <span class="config-summary-val">${escapeHtml(getCategoryDisplayName())}</span>
                            </div>
                            <div class="config-summary-row">
                                <span class="text-muted-soft">Palabras</span>
                                <span class="config-summary-val">${availableWords}</span>
                            </div>
                            <div class="config-summary-row">
                                <span class="text-muted-soft">Impostores</span>
                                <span class="config-summary-val">${state.impostorsConfigured}</span>
                            </div>
                            <div class="config-summary-row">
                                <span class="text-muted-soft">Jugadores</span>
                                <span class="config-summary-val">${state.players.length}</span>
                            </div>
                        </div>

                        <div class="config-validation-list">
                            ${validationHtml}
                            ${state.startError ? `
                                <div class="app-alert app-alert-danger">${ICONS.alert}<span>${escapeHtml(state.startError)}</span></div>
                            ` : ''}
                        </div>

                        <button
                            type="button"
                            class="btn-app btn-primary-brand config-start-btn"
                            data-action="start-game"
                            ${canStart ? '' : 'disabled'}
                        >
                            <span>Iniciar partida</span>
                            ${ICONS.arrowRight}
                        </button>
                    </aside>
                </div>
            </main>
        `;
    }

    function onClick(event) {
        const actionEl = event.target.closest('[data-action]');
        if (!actionEl) return;

        const { action, index } = actionEl.dataset;

        if (action === 'back') {
            navigate('home');
        } else if (action === 'go-words') {
            navigate('words');
        } else if (action === 'retry-categories') {
            fetchCategories();
        } else if (action === 'impostors-dec') {
            changeImpostors(-1);
        } else if (action === 'impostors-inc') {
            changeImpostors(1);
        } else if (action === 'add-player') {
            addPlayer({ keepFocus: true });
        } else if (action === 'remove-player') {
            removePlayer(Number(index));
        } else if (action === 'clear-players') {
            clearPlayers();
        } else if (action === 'start-game') {
            handleStartGame();
        }
    }

    function onChange(event) {
        if (event.target.id !== 'categorySelect') return;

        const value = event.target.value;
        if (value === ALL_CATEGORIES_VALUE) {
            state.categoryMode = 'all';
            state.categoryId = null;
        } else {
            state.categoryMode = 'single';
            state.categoryId = value;
        }

        state.startError = null;
        persistCurrentConfig();
        render();
    }

    function onInput(event) {
        if (event.target.id === 'playerNameInput') {
            state.playerInputValue = event.target.value;
        }
    }

    function onKeyDown(event) {
        if (event.target.id === 'playerNameInput' && event.key === 'Enter') {
            event.preventDefault();
            addPlayer({ keepFocus: true });
        }
    }

    container.addEventListener('click', onClick);
    container.addEventListener('change', onChange);
    container.addEventListener('input', onInput);
    container.addEventListener('keydown', onKeyDown);

    render();
    fetchCategories();

    return () => {
        disposed = true;
        container.removeEventListener('click', onClick);
        container.removeEventListener('change', onChange);
        container.removeEventListener('input', onInput);
        container.removeEventListener('keydown', onKeyDown);
    };
}
