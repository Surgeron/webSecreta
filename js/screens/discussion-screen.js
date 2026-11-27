import { goToVoting, pickStartingPlayer } from '../core/game-engine.js';
import { getState, resetState, updateState } from '../storage/game-store.js';
import { ICONS, escapeHtml } from './ui-helpers.js';

const SPIN_STEPS = 7;
const SPIN_STEP_MS = 60;

export function mount(container, { navigate }) {
    const initialState = getState();
    const initialAlive = initialState.players.filter((player) => player.alive);

    if (initialState.phase !== 'discussion' || initialAlive.length === 0) {
        navigate('config');
        return () => {};
    }

    if (!initialState.startingPlayerId) {
        updateState((state) => pickStartingPlayer(state));
    }

    let showCancelModal = false;
    let isSpinning = false;
    let spinTimer = null;
    let disposed = false;

    function clearSpinTimer() {
        if (spinTimer !== null) {
            clearTimeout(spinTimer);
            spinTimer = null;
        }
    }

    function runReselectRoulette() {
        const current = getState();
        const alivePlayers = current.players.filter((player) => player.alive);
        if (alivePlayers.length <= 1 || isSpinning) return;

        updateState((state) => pickStartingPlayer(state, { excludeCurrent: true }));
        const nextState = getState();
        const finalStarter = alivePlayers.find((p) => p.id === nextState.startingPlayerId) ?? alivePlayers[0];

        isSpinning = true;
        render();

        let step = 0;
        const tick = () => {
            if (disposed || !isSpinning) return;

            const nameEl = container.querySelector('.starter-name');
            const avatarEl = container.querySelector('.starter-avatar-inner');

            if (step < SPIN_STEPS) {
                const preview = alivePlayers[step % alivePlayers.length];
                if (nameEl) nameEl.textContent = preview.name;
                if (avatarEl) avatarEl.textContent = preview.name.charAt(0).toUpperCase();
                step += 1;
                spinTimer = setTimeout(tick, SPIN_STEP_MS);
            } else {
                isSpinning = false;
                if (nameEl) nameEl.textContent = finalStarter.name;
                if (avatarEl) avatarEl.textContent = finalStarter.name.charAt(0).toUpperCase();
                render();
            }
        };

        spinTimer = setTimeout(tick, SPIN_STEP_MS);
    }

    function buildCancelModalHtml() {
        if (!showCancelModal) return '';

        return `
            <div class="app-modal-backdrop" data-action="modal-backdrop">
                <div class="app-modal" role="dialog" aria-modal="true" aria-labelledby="cancelDiscussionTitle">
                    <h2 id="cancelDiscussionTitle" class="app-modal-title">Cancelar partida</h2>
                    <div class="app-modal-body">
                        <p class="mb-0">Se va a terminar la partida actual y vas a volver a la configuración.</p>
                    </div>
                    <div class="app-modal-actions">
                        <button type="button" class="btn-app btn-ghost" data-action="close-cancel-modal">
                            Seguir jugando
                        </button>
                        <button type="button" class="btn-app btn-accent-red" data-action="confirm-cancel">
                            Cancelar partida
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    function render() {
        const gameState = getState();
        const alivePlayers = gameState.players.filter((player) => player.alive);
        const eliminatedPlayers = gameState.players.filter((player) => !player.alive);
        const starter = alivePlayers.find((player) => player.id === gameState.startingPlayerId)
            ?? alivePlayers[0];

        const starterInitial = starter.name.charAt(0).toUpperCase();

        const aliveChipsHtml = alivePlayers.map((player) => {
            const isStarter = !isSpinning && player.id === starter.id;
            return `
                <span class="player-chip ${isStarter ? 'is-starter' : ''}">
                    ${escapeHtml(player.name)}${isStarter ? ' · empieza' : ''}
                </span>
            `;
        }).join('');

        const eliminatedHtml = eliminatedPlayers.length === 0
            ? ''
            : `
                <div>
                    <p class="mono-tag roster-section-title">Eliminados</p>
                    <div class="chips-wrap">
                        ${eliminatedPlayers.map((player) => `
                            <span class="player-chip is-eliminated">${escapeHtml(player.name)}</span>
                        `).join('')}
                    </div>
                </div>
            `;

        container.innerHTML = `
            <main class="screen-container">
                <header class="game-topbar">
                    <div class="game-topbar-meta">
                        <span class="badge-soft badge-soft-cyan">Ronda ${String(gameState.round).padStart(2, '0')}</span>
                        <span class="badge-soft">${alivePlayers.length} en pie</span>
                    </div>
                    <button type="button" class="btn-app btn-ghost btn-cancel-match" data-action="open-cancel-modal">
                        Cancelar
                    </button>
                </header>

                <section class="app-card starter-card ${isSpinning ? 'is-spinning' : ''} stagger-item" style="--delay: 40ms;">
                    <div class="starter-avatar-wrap" aria-hidden="true">
                        <div class="starter-avatar-orbit"></div>
                        <div class="starter-avatar-inner">${escapeHtml(starterInitial)}</div>
                    </div>
                    <span class="mono-tag">Arranca dando una pista</span>
                    <h1 class="starter-name">${escapeHtml(starter.name)}</h1>
                    <p class="starter-hint">
                        Cada jugador dice una pista en orden y después debaten quién miente.
                    </p>

                    <div class="starter-actions">
                        <button
                            type="button"
                            class="btn-app btn-accent-cyan"
                            data-action="reselect-starter"
                            ${alivePlayers.length <= 1 || isSpinning ? 'disabled' : ''}
                        >
                            ${ICONS.shuffle}
                            <span>${isSpinning ? 'Sorteando...' : 'Sortear otro'}</span>
                        </button>
                        <button
                            type="button"
                            class="btn-app btn-primary-brand"
                            data-action="go-voting"
                            ${isSpinning ? 'disabled' : ''}
                        >
                            <span>Ir a votación</span>
                            ${ICONS.arrowRight}
                        </button>
                    </div>
                </section>

                <section class="app-card roster-card stagger-item" style="--delay: 100ms;">
                    <div>
                        <p class="mono-tag roster-section-title">Jugadores en pie</p>
                        <div class="chips-wrap">${aliveChipsHtml}</div>
                    </div>
                    ${eliminatedHtml}
                </section>
            </main>
            ${buildCancelModalHtml()}
        `;
    }

    function onClick(event) {
        if (event.target.dataset.action === 'modal-backdrop') {
            showCancelModal = false;
            render();
            return;
        }

        const actionEl = event.target.closest('[data-action]');
        if (!actionEl) return;

        const { action } = actionEl.dataset;

        if (action === 'reselect-starter') {
            runReselectRoulette();
        } else if (action === 'go-voting') {
            clearSpinTimer();
            isSpinning = false;
            updateState(goToVoting);
            navigate('voting');
        } else if (action === 'open-cancel-modal') {
            clearSpinTimer();
            isSpinning = false;
            showCancelModal = true;
            render();
        } else if (action === 'close-cancel-modal') {
            showCancelModal = false;
            render();
        } else if (action === 'confirm-cancel') {
            clearSpinTimer();
            resetState();
            navigate('config');
        }
    }

    function onDocumentKeyDown(event) {
        if (event.key === 'Escape' && showCancelModal) {
            showCancelModal = false;
            render();
        }
    }

    container.addEventListener('click', onClick);
    document.addEventListener('keydown', onDocumentKeyDown);

    render();

    return () => {
        disposed = true;
        clearSpinTimer();
        container.removeEventListener('click', onClick);
        document.removeEventListener('keydown', onDocumentKeyDown);
    };
}
