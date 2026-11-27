import { advanceReveal, markCurrentPlayerSeen } from '../core/game-engine.js';
import { getState, resetState, updateState } from '../storage/game-store.js';
import { escapeHtml } from './ui-helpers.js';

const PEEK_THRESHOLD_RATIO = 0.45;
const LOCK_COOLDOWN_MS = 800;

export function mount(container, { navigate }) {
    const initialState = getState();
    if (initialState.phase !== 'reveal' || initialState.players.length === 0) {
        navigate('config');
        return () => {};
    }

    document.body.classList.add('reveal-lock-scroll');

    const ui = {
        step: 'handoff', // 'handoff' | 'swipe' | 'locked' | 'all_done'
        cooldownActive: false,
        showCancelModal: false,
    };

    const drag = {
        active: false,
        pointerId: null,
        startY: 0,
        maxTravel: 260,
        peekedEnough: false,
    };

    let cooldownTimer = null;
    let disposed = false;

    function clearCooldownTimer() {
        if (cooldownTimer !== null) {
            clearTimeout(cooldownTimer);
            cooldownTimer = null;
        }
    }

    function getCoverElement() {
        return container.querySelector('.reveal-cover-card');
    }

    function lockAfterPeek() {
        updateState(markCurrentPlayerSeen);
        ui.step = 'locked';
        ui.cooldownActive = true;
        render();

        clearCooldownTimer();
        cooldownTimer = setTimeout(() => {
            if (disposed) return;
            ui.cooldownActive = false;
            render();
        }, LOCK_COOLDOWN_MS);
    }

    function finishDrag({ allowLock }) {
        if (!drag.active) return;

        const shouldLock = allowLock && drag.peekedEnough;
        const pointerId = drag.pointerId;
        const coverEl = getCoverElement();

        drag.active = false;
        drag.pointerId = null;
        drag.peekedEnough = false;

        if (coverEl) {
            try {
                if (pointerId !== null && coverEl.hasPointerCapture?.(pointerId)) {
                    coverEl.releasePointerCapture(pointerId);
                }
            } catch {
                // Ignorar si el navegador ya liberó la captura.
            }
            coverEl.classList.remove('is-dragging');
            coverEl.classList.add('is-snapping');
            coverEl.style.transform = 'translateY(0px)';
        }

        if (shouldLock && ui.step === 'swipe') {
            lockAfterPeek();
        }
    }

    function buildRoleCardHtml(gameState, player) {
        if (ui.step !== 'swipe') {
            return '<div class="reveal-role-card is-cleared" aria-hidden="true"></div>';
        }

        if (player.role === 'impostor') {
            const subtext = gameState.isEasterEgg
                ? 'Puede que no seas el único...'
                : 'Disimulá y tratá de adivinar la palabra.';

            return `
                <div class="reveal-role-card is-impostor">
                    <span class="reveal-role-badge">Tu rol</span>
                    <div class="reveal-impostor-title">SOS EL IMPOSTOR</div>
                    <p class="reveal-role-subtext">${escapeHtml(subtext)}</p>
                </div>
            `;
        }

        return `
            <div class="reveal-role-card is-innocent">
                <span class="reveal-role-badge">Tu palabra secreta</span>
                <div class="reveal-secret-word">${escapeHtml(gameState.secretWord)}</div>
                ${gameState.wordCategoryName ? `
                    <p class="reveal-role-subtext">Categoría: ${escapeHtml(gameState.wordCategoryName)}</p>
                ` : ''}
            </div>
        `;
    }

    function buildStageHtml(gameState) {
        const totalPlayers = gameState.players.length;
        const currentIndex = gameState.revealIndex;
        const currentPlayer = gameState.players[currentIndex];
        const nextPlayer = gameState.players[currentIndex + 1] ?? null;

        if (ui.step === 'all_done') {
            return `
                <section class="app-card reveal-done-card">
                    <p class="reveal-eyebrow">Reparto completo</p>
                    <h1 class="reveal-player-title">¡Todos vieron su rol!</h1>
                    <p class="reveal-privacy-note">
                        Ya pueden apoyar el celular en la mesa para arrancar la ronda.
                    </p>
                    <button
                        type="button"
                        class="btn-app btn-accent-red reveal-action-btn mt-2"
                        data-action="start-discussion"
                    >
                        Empezar discusión
                    </button>
                </section>
            `;
        }

        if (ui.step === 'handoff') {
            return `
                <section class="app-card reveal-handoff-card">
                    <p class="reveal-eyebrow">Pasale el celular a</p>
                    <h1 class="reveal-player-title">${escapeHtml(currentPlayer.name)}</h1>
                    <p class="reveal-privacy-note">
                        Asegurate de que nadie más esté mirando la pantalla antes de destapar tu rol.
                    </p>
                    <button
                        type="button"
                        class="btn-app btn-accent-cyan reveal-action-btn mt-2"
                        data-action="confirm-identity"
                    >
                        Soy ${escapeHtml(currentPlayer.name)}
                    </button>
                </section>
            `;
        }

        const isLocked = ui.step === 'locked';
        const coverClass = isLocked ? 'reveal-cover-card is-locked' : 'reveal-cover-card';
        const cueHtml = isLocked
            ? '<span class="reveal-locked-cue">🔒 Rol visto y bloqueado</span>'
            : '<span class="reveal-swipe-cue">↑ Deslizá hacia arriba y sostené</span>';

        let nextButtonLabel = '';
        if (isLocked) {
            if (ui.cooldownActive) {
                nextButtonLabel = 'Bloqueando... esperá un instante';
            } else if (nextPlayer) {
                nextButtonLabel = `Pasar a ${nextPlayer.name}`;
            } else {
                nextButtonLabel = 'Listo, ocultar rol';
            }
        }

        return `
            <div class="reveal-deck no-select">
                ${buildRoleCardHtml(gameState, currentPlayer)}

                <div class="${coverClass}">
                    <div class="reveal-cover-handle" aria-hidden="true"></div>
                    <div class="reveal-cover-center">
                        <p class="reveal-eyebrow">${isLocked ? 'Listo' : 'Turno de'}</p>
                        <h1 class="reveal-player-title">${escapeHtml(currentPlayer.name)}</h1>
                    </div>
                    ${cueHtml}
                </div>
            </div>

            <div class="reveal-footer-controls">
                ${isLocked ? `
                    ${ui.cooldownActive ? `
                        <div class="lock-progress-track" aria-hidden="true">
                            <div class="lock-progress-bar"></div>
                        </div>
                    ` : ''}
                    <button
                        type="button"
                        class="btn-app btn-accent-red reveal-action-btn"
                        data-action="next-player"
                        ${ui.cooldownActive ? 'disabled' : ''}
                    >${escapeHtml(nextButtonLabel)}</button>
                ` : `
                    <p class="reveal-privacy-note text-center mx-auto">
                        Al soltar el dedo, la carta vuelve a taparse y queda bloqueada.
                    </p>
                `}
            </div>
        `;
    }

    function buildCancelModalHtml() {
        if (!ui.showCancelModal) return '';

        return `
            <div class="app-modal-backdrop" data-action="modal-backdrop">
                <div class="app-modal" role="dialog" aria-modal="true" aria-labelledby="cancelMatchTitle">
                    <h2 id="cancelMatchTitle" class="app-modal-title">Cancelar partida</h2>
                    <div class="app-modal-body">
                        <p class="mb-0">Se va a perder el reparto actual y vas a volver a la configuración.</p>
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
        const total = gameState.players.length;
        const stepNumber = ui.step === 'all_done' ? total : gameState.revealIndex + 1;
        const progressPercent = total > 0 ? Math.round((stepNumber / total) * 100) : 0;

        container.innerHTML = `
            <main class="screen-container reveal-screen no-select">
                <header class="reveal-topbar">
                    <div class="reveal-progress-wrap">
                        <span class="reveal-progress-label">
                            ${ui.step === 'all_done'
                                ? `${total} de ${total} listos`
                                : `Jugador ${stepNumber} de ${total}`}
                        </span>
                        <div class="reveal-progress-track">
                            <div class="reveal-progress-fill" style="width: ${progressPercent}%"></div>
                        </div>
                    </div>

                    <button type="button" class="btn-app btn-ghost btn-cancel-match" data-action="open-cancel-modal">
                        Cancelar
                    </button>
                </header>

                <div class="reveal-stage">
                    ${buildStageHtml(gameState)}
                </div>
            </main>
            ${buildCancelModalHtml()}
        `;
    }

    function onPointerDown(event) {
        if (ui.step !== 'swipe' || ui.showCancelModal) return;
        const coverEl = event.target.closest('.reveal-cover-card');
        if (!coverEl || coverEl.classList.contains('is-locked')) return;
        if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') return;

        event.preventDefault();
        drag.active = true;
        drag.pointerId = event.pointerId;
        drag.startY = event.clientY;
        drag.maxTravel = Math.max(180, Math.round(coverEl.offsetHeight * 0.85));
        drag.peekedEnough = false;

        coverEl.classList.remove('is-snapping');
        coverEl.classList.add('is-dragging');

        try {
            coverEl.setPointerCapture?.(event.pointerId);
        } catch {
            // El seguimiento por window cubre el caso si setPointerCapture falla.
        }
    }

    function onPointerMove(event) {
        if (!drag.active || event.pointerId !== drag.pointerId) return;
        const coverEl = getCoverElement();
        if (!coverEl) return;

        const rawDelta = event.clientY - drag.startY;
        const offset = Math.max(-drag.maxTravel, Math.min(0, rawDelta));
        coverEl.style.transform = `translateY(${offset}px)`;

        const ratio = Math.abs(offset) / drag.maxTravel;
        if (ratio >= PEEK_THRESHOLD_RATIO) {
            drag.peekedEnough = true;
        }
    }

    function onPointerUp(event) {
        if (!drag.active || event.pointerId !== drag.pointerId) return;
        finishDrag({ allowLock: true });
    }

    function onPointerCancel(event) {
        if (!drag.active || event.pointerId !== drag.pointerId) return;
        finishDrag({ allowLock: false });
    }

    function onVisibilityOrBlur() {
        if (drag.active) {
            finishDrag({ allowLock: false });
        }
    }

    function onClick(event) {
        if (event.target.dataset.action === 'modal-backdrop') {
            ui.showCancelModal = false;
            render();
            return;
        }

        const actionEl = event.target.closest('[data-action]');
        if (!actionEl) return;

        const { action } = actionEl.dataset;

        if (action === 'confirm-identity') {
            ui.step = 'swipe';
            render();
        } else if (action === 'next-player') {
            if (ui.cooldownActive) return;
            const gameState = getState();
            const isLastPlayer = gameState.revealIndex >= gameState.players.length - 1;

            if (isLastPlayer) {
                ui.step = 'all_done';
                render();
            } else {
                updateState(advanceReveal);
                ui.step = 'handoff';
                render();
            }
        } else if (action === 'start-discussion') {
            updateState(advanceReveal);
            navigate('discussion');
        } else if (action === 'open-cancel-modal') {
            finishDrag({ allowLock: false });
            ui.showCancelModal = true;
            render();
        } else if (action === 'close-cancel-modal') {
            ui.showCancelModal = false;
            render();
        } else if (action === 'confirm-cancel') {
            resetState();
            navigate('config');
        }
    }

    function onContextMenu(event) {
        if (event.target.closest('.reveal-deck')) {
            event.preventDefault();
        }
    }

    function onDocumentKeyDown(event) {
        if (event.key === 'Escape' && ui.showCancelModal) {
            ui.showCancelModal = false;
            render();
        }
    }

    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('click', onClick);
    container.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('blur', onVisibilityOrBlur);
    document.addEventListener('visibilitychange', onVisibilityOrBlur);
    document.addEventListener('keydown', onDocumentKeyDown);

    render();

    return () => {
        disposed = true;
        clearCooldownTimer();
        document.body.classList.remove('reveal-lock-scroll');
        container.removeEventListener('pointerdown', onPointerDown);
        container.removeEventListener('click', onClick);
        container.removeEventListener('contextmenu', onContextMenu);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerCancel);
        window.removeEventListener('blur', onVisibilityOrBlur);
        document.removeEventListener('visibilitychange', onVisibilityOrBlur);
        document.removeEventListener('keydown', onDocumentKeyDown);
    };
}
