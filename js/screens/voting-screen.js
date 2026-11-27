import { eliminatePlayer, goBackToDiscussion } from '../core/game-engine.js';
import { getState, updateState } from '../storage/game-store.js';
import { ICONS, escapeHtml } from './ui-helpers.js';

export function mount(container, { navigate }) {
    const initialState = getState();
    const initialAlive = initialState.players.filter((player) => player.alive);

    if (initialState.phase !== 'voting' || initialAlive.length === 0) {
        navigate('config');
        return () => {};
    }

    let selectedPlayerId = null;

    function render() {
        const gameState = getState();
        const alivePlayers = gameState.players.filter((player) => player.alive);
        const selectedPlayer = alivePlayers.find((player) => player.id === selectedPlayerId) ?? null;

        if (selectedPlayerId && !selectedPlayer) {
            selectedPlayerId = null;
        }

        const cardsHtml = alivePlayers.map((player, index) => {
            const isSelected = player.id === selectedPlayerId;
            const initial = player.name.charAt(0).toUpperCase();

            return `
                <button
                    type="button"
                    class="vote-card ${isSelected ? 'is-selected' : ''} stagger-item"
                    style="--delay: ${Math.min(index * 35, 240)}ms;"
                    data-action="select-player"
                    data-id="${escapeHtml(player.id)}"
                    aria-pressed="${isSelected ? 'true' : 'false'}"
                >
                    ${isSelected ? `<span class="vote-check-badge">${ICONS.check}</span>` : ''}
                    <span class="vote-avatar" aria-hidden="true">${escapeHtml(initial)}</span>
                    <span class="vote-name">${escapeHtml(player.name)}</span>
                    <span class="vote-cue">${isSelected ? 'Seleccionado' : 'Elegir'}</span>
                </button>
            `;
        }).join('');

        const confirmBarHtml = selectedPlayer
            ? `
                <div class="voting-confirm-bar">
                    <div class="voting-confirm-inner">
                        <p class="voting-confirm-text">
                            ¿Eliminar a <span class="voting-confirm-name">${escapeHtml(selectedPlayer.name)}</span>?
                        </p>
                        <div class="voting-confirm-actions">
                            <button type="button" class="btn-app btn-ghost" data-action="cancel-selection">
                                Cancelar
                            </button>
                            <button type="button" class="btn-app btn-accent-red" data-action="confirm-elimination">
                                Eliminar
                            </button>
                        </div>
                    </div>
                </div>
            `
            : '';

        container.innerHTML = `
            <main class="screen-container voting-screen ${selectedPlayer ? 'has-selection' : ''}">
                <header class="game-topbar">
                    <button type="button" class="btn-app btn-ghost" data-action="back-discussion">
                        ${ICONS.arrowLeft}
                        <span>Discusión</span>
                    </button>
                    <div class="game-topbar-meta">
                        <span class="badge-soft badge-soft-cyan">Ronda ${String(gameState.round).padStart(2, '0')}</span>
                        <span class="badge-soft">${alivePlayers.length} en pie</span>
                    </div>
                </header>

                <span class="mono-tag mb-1">Veredicto de mesa</span>
                <h1 class="screen-title mb-2">Votación</h1>
                <p class="voting-intro">
                    Decidan en grupo quién fue el más votado y marquen al jugador para eliminarlo.
                </p>

                <section class="voting-grid" aria-label="Jugadores en pie">
                    ${cardsHtml}
                </section>
            </main>
            ${confirmBarHtml}
        `;
    }

    function onClick(event) {
        const actionEl = event.target.closest('[data-action]');
        if (!actionEl) return;

        const { action, id } = actionEl.dataset;

        if (action === 'back-discussion') {
            updateState(goBackToDiscussion);
            navigate('discussion');
        } else if (action === 'select-player') {
            selectedPlayerId = selectedPlayerId === id ? null : id;
            render();
        } else if (action === 'cancel-selection') {
            selectedPlayerId = null;
            render();
        } else if (action === 'confirm-elimination' && selectedPlayerId) {
            const targetId = selectedPlayerId;
            updateState((state) => eliminatePlayer(state, targetId));
            navigate('results');
        }
    }

    container.addEventListener('click', onClick);
    render();

    return () => {
        container.removeEventListener('click', onClick);
    };
}
