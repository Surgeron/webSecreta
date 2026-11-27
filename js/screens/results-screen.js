import {
    getRoundOutcomeSummary,
    pickUniformWord,
    startMatch,
    startNextRound,
} from '../core/game-engine.js';
import { getCachedCategories, loadCategories } from '../storage/words-repo.js';
import {
    getState,
    resetState,
    setState,
    updateState,
} from '../storage/game-store.js';
import { escapeHtml } from './ui-helpers.js';

const FAKE_ERROR_CODES = [
    'ERR_ROLE_SYNC_503',
    'ERR_STATE_DESYNC_409',
    'ERR_READ_TIMEOUT_504',
];

export function mount(container, { navigate }) {
    const initialState = getState();
    if (
        (initialState.phase !== 'round_result' && initialState.phase !== 'game_over') ||
        initialState.players.length === 0
    ) {
        navigate('config');
        return () => {};
    }

    let isStartingRematch = false;
    let rematchError = null;
    let disposed = false;

    async function handleRematch() {
        if (isStartingRematch) return;

        const gameState = getState();
        isStartingRematch = true;
        rematchError = null;
        render();

        let categories = getCachedCategories();
        if (categories.length === 0) {
            const result = await loadCategories();
            if (disposed) return;
            if (!result.success) {
                isStartingRematch = false;
                rematchError = result.error || 'No se pudieron cargar las palabras para la revancha.';
                render();
                return;
            }
            categories = result.categories || [];
        }

        const wordSelection = pickUniformWord(categories, {
            categoryMode: gameState.config.categoryMode,
            categoryId: gameState.config.categoryId,
            excludeWord: gameState.secretWord,
        });

        try {
            const nextMatch = startMatch({
                playerNames: gameState.players.map((player) => player.name),
                config: gameState.config,
                wordSelection,
            });
            setState(nextMatch);
            navigate('reveal');
        } catch (error) {
            isStartingRematch = false;
            rematchError = error.message || 'No se pudo iniciar la revancha.';
            render();
        }
    }

    function renderRoundContinue(gameState, summary) {
        const eliminated = summary.eliminatedPlayer;
        const avatar = eliminated?.name?.charAt(0).toUpperCase() ?? '?';
        const errorCode = FAKE_ERROR_CODES[(gameState.round - 1) % FAKE_ERROR_CODES.length];

        let eliminatedCardHtml;
        let metricsHtml;
        let nextButtonLabel;

        if (summary.showFakeError) {
            eliminatedCardHtml = `
                <section class="app-card eliminated-summary-card is-fake-error">
                    <div class="eliminated-avatar" aria-hidden="true">${escapeHtml(avatar)}</div>
                    <h1 class="eliminated-player-name">${escapeHtml(eliminated?.name ?? 'Jugador')}</h1>
                    <p class="text-muted-soft mb-1">Eliminado en la ronda ${gameState.round}</p>

                    <div class="fake-error-box" role="status">
                        <span class="fake-error-icon" aria-hidden="true">!</span>
                        <h2 class="fake-error-title">No se pudo obtener el rol</h2>
                        <p class="fake-error-detail">
                            Error de sincronización al leer el rol del jugador. Podés continuar la partida normalmente.
                        </p>
                        <code class="error-code-pill">${errorCode}</code>
                    </div>
                </section>
            `;

            metricsHtml = `
                <div class="metric-box">
                    <span class="metric-label">Jugadores en pie</span>
                    <span class="metric-value">${summary.aliveCount}</span>
                </div>
                <div class="metric-box">
                    <span class="metric-label">Próxima ronda</span>
                    <span class="metric-value">${gameState.round + 1}</span>
                </div>
            `;

            nextButtonLabel = 'Continuar a la siguiente ronda';
        } else {
            const wasImpostor = eliminated?.role === 'impostor';
            eliminatedCardHtml = `
                <section class="app-card eliminated-summary-card ${wasImpostor ? 'was-impostor' : 'was-innocent'}">
                    <div class="eliminated-avatar" aria-hidden="true">${escapeHtml(avatar)}</div>
                    <h1 class="eliminated-player-name">${escapeHtml(eliminated?.name ?? 'Jugador')}</h1>
                    <p class="role-verdict ${wasImpostor ? 'is-impostor' : 'is-innocent'}">
                        ${wasImpostor ? 'Era impostor' : 'Era inocente'}
                    </p>
                </section>
            `;

            metricsHtml = `
                <div class="metric-box">
                    <span class="metric-label">En pie</span>
                    <span class="metric-value">${summary.aliveCount}</span>
                </div>
                <div class="metric-box">
                    <span class="metric-label">Impostores vivos</span>
                    <span class="metric-value">${summary.aliveImpostors}</span>
                </div>
                <div class="metric-box">
                    <span class="metric-label">Próxima ronda</span>
                    <span class="metric-value">${gameState.round + 1}</span>
                </div>
            `;

            nextButtonLabel = 'Siguiente ronda';
        }

        container.innerHTML = `
            <main class="screen-container">
                <header class="game-topbar">
                    <div class="game-topbar-meta">
                        <span class="badge-soft badge-soft-cyan">Fin de ronda ${gameState.round}</span>
                    </div>
                </header>

                <div class="results-stack">
                    ${eliminatedCardHtml}

                    <section class="app-card">
                        <div class="metrics-grid">${metricsHtml}</div>
                    </section>

                    <button type="button" class="btn-app btn-accent-red w-100" data-action="next-round">
                        ${nextButtonLabel}
                    </button>
                </div>
            </main>
        `;
    }

    function renderGameOver(gameState, summary) {
        const eliminated = summary.eliminatedPlayer;
        const playersById = new Map(gameState.players.map((player) => [player.id, player]));

        let bannerClass = 'is-innocents';
        let title = '¡Ganaron los inocentes!';
        let subtitle = 'Encontraron a todos los impostores de la mesa.';

        if (summary.winner === 'impostors') {
            bannerClass = 'is-impostors';
            title = '¡Ganaron los impostores!';
            subtitle = 'Igualaron en número a los inocentes.';
        } else if (summary.winner === 'easter_egg') {
            bannerClass = 'is-easter-egg';
            title = '¡Eran todos impostores!';
            subtitle = 'Nunca hubo palabra secreta ni errores de la app. Se engañaron entre todos.';
        }

        let lastEliminatedPill = '';
        if (eliminated) {
            if (gameState.isEasterEgg) {
                lastEliminatedPill = `<span class="last-out-pill">Último eliminado: ${escapeHtml(eliminated.name)}</span>`;
            } else {
                const roleLabel = eliminated.role === 'impostor' ? 'era impostor' : 'era inocente';
                lastEliminatedPill = `<span class="last-out-pill">Último eliminado: ${escapeHtml(eliminated.name)} (${roleLabel})</span>`;
            }
        }

        const eliminationOrderHtml = gameState.eliminatedOrder
            .map((id, index) => {
                const player = playersById.get(id);
                if (!player) return '';
                return `
                    <span class="elimination-step">
                        <span class="elimination-step-num">#${index + 1}</span>
                        <span>${escapeHtml(player.name)}</span>
                    </span>
                `;
            })
            .join('');

        let detailsHtml = '';
        if (gameState.isEasterEgg) {
            detailsHtml = `
                <div class="metrics-grid">
                    <div class="metric-box">
                        <span class="metric-label">Rondas jugadas</span>
                        <span class="metric-value">${gameState.round}</span>
                    </div>
                    <div class="metric-box">
                        <span class="metric-label">Sobrevivientes</span>
                        <span class="metric-value">${summary.aliveCount}</span>
                    </div>
                    <div class="metric-box">
                        <span class="metric-label">Eliminados</span>
                        <span class="metric-value">${gameState.eliminatedOrder.length}</span>
                    </div>
                </div>
            `;
        } else {
            const impostors = gameState.players.filter((player) => player.role === 'impostor');
            const impostorsHtml = impostors.map((imp) => `
                <div class="impostor-row">
                    <span class="impostor-row-name">${escapeHtml(imp.name)}</span>
                    <span class="badge-soft ${imp.alive ? 'badge-soft-red' : ''}">
                        ${imp.alive ? 'Sobrevivió' : 'Eliminado'}
                    </span>
                </div>
            `).join('');

            detailsHtml = `
                <div class="secret-word-highlight">
                    <span class="secret-word-label">Palabra secreta</span>
                    <div class="secret-word-value">${escapeHtml(gameState.secretWord)}</div>
                    ${gameState.wordCategoryName ? `
                        <span class="secret-word-category">Categoría: ${escapeHtml(gameState.wordCategoryName)}</span>
                    ` : ''}
                </div>

                <div class="metrics-grid">
                    <div class="metric-box">
                        <span class="metric-label">Rondas jugadas</span>
                        <span class="metric-value">${gameState.round}</span>
                    </div>
                    <div class="metric-box">
                        <span class="metric-label">Impostores</span>
                        <span class="metric-value">${impostors.length}</span>
                    </div>
                </div>

                <div>
                    <p class="summary-block-title">Quiénes eran impostores</p>
                    <div class="impostor-list">${impostorsHtml}</div>
                </div>
            `;
        }

        container.innerHTML = `
            <main class="screen-container">
                <div class="results-stack">
                    <section class="app-card victory-banner ${bannerClass}">
                        ${lastEliminatedPill}
                        <h1 class="victory-title">${title}</h1>
                        <p class="victory-subtitle">${subtitle}</p>
                    </section>

                    <section class="app-card summary-reveal-box">
                        ${detailsHtml}

                        ${eliminationOrderHtml ? `
                            <div>
                                <p class="summary-block-title">Orden de eliminaciones</p>
                                <div class="elimination-order-list">${eliminationOrderHtml}</div>
                            </div>
                        ` : ''}
                    </section>

                    ${rematchError ? `
                        <div class="app-alert app-alert-danger">${escapeHtml(rematchError)}</div>
                    ` : ''}

                    <div class="results-actions">
                        <button
                            type="button"
                            class="btn-app btn-accent-red"
                            data-action="rematch"
                            ${isStartingRematch ? 'disabled' : ''}
                        >
                            ${isStartingRematch ? 'Preparando...' : 'Revancha rápida'}
                        </button>
                        <button
                            type="button"
                            class="btn-app btn-accent-cyan"
                            data-action="reconfigure"
                            ${isStartingRematch ? 'disabled' : ''}
                        >
                            Cambiar configuración
                        </button>
                        <button
                            type="button"
                            class="btn-app btn-ghost"
                            data-action="go-home"
                            ${isStartingRematch ? 'disabled' : ''}
                        >
                            Inicio
                        </button>
                    </div>
                </div>
            </main>
        `;
    }

    function render() {
        const gameState = getState();
        const summary = getRoundOutcomeSummary(gameState);

        if (gameState.phase === 'game_over') {
            renderGameOver(gameState, summary);
        } else {
            renderRoundContinue(gameState, summary);
        }
    }

    function onClick(event) {
        const actionEl = event.target.closest('[data-action]');
        if (!actionEl) return;

        const { action } = actionEl.dataset;

        if (action === 'next-round') {
            updateState(startNextRound);
            navigate('discussion');
        } else if (action === 'rematch') {
            handleRematch();
        } else if (action === 'reconfigure') {
            resetState();
            navigate('config');
        } else if (action === 'go-home') {
            resetState();
            navigate('home');
        }
    }

    container.addEventListener('click', onClick);
    render();

    return () => {
        disposed = true;
        container.removeEventListener('click', onClick);
    };
}
