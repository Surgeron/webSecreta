import { advanceReveal, markCurrentPlayerSeen } from '../core/game-engine.js';
import { getState, resetState, updateState } from '../storage/game-store.js';
import { ICONS, escapeHtml } from './ui-helpers.js';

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

    function getDeckElement() {
        return container.querySelector('.reveal-deck');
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
        const deckEl = getDeckElement();

        drag.active = false;
        drag.pointerId = null;
        drag.peekedEnough = false;

        if (deckEl) {
            deckEl.style.setProperty('--peek-progress', '0');
            deckEl.classList.remove('is-threshold-reached');
        }

        if (coverEl) {
            try {
                if (pointerId !== null && coverEl.hasPointerCapture?.(pointerId)) {
                    coverEl.releasePointerCapture(pointerId);
                }
            } catch {
                // El seguimiento global cubre si falla releasePointerCapture.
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
                    <span class="badge-soft badge-soft-red">Rol asignado</span>
                    <div class="reveal-impostor-title">SOS EL IMPOSTOR</div>
                    <p class="reveal-role-subtext">${escapeHtml(subtext)}</p>
                </div>
            `;
        }

        return `
            <div class="reveal-role-card is-innocent">
                <span class="badge-soft badge-soft-cyan">Palabra secreta</span>
                <div class="reveal-secret-word">${escapeHtml(gameState.secretWord)}</div>
                ${gameState.wordCategoryName ? `
                    <p class="reveal-role-subtext">Categoría · ${escapeHtml(gameState.wordCategoryName)}</p>
                ` : ''}
            </div>
        `;
    }

    function buildStageHtml(gameState) {
        const currentIndex = gameState.revealIndex;
        const currentPlayer = gameState.players[currentIndex];
        const nextPlayer = gameState.players[currentIndex + 1] ?? null;

        if (ui.step === 'all_done') {
            return `
                <section class="app-card reveal-done-card">
                    <div class="reveal-done-badge">${ICONS.check}</div>
                    <span class="mono-tag">Reparto completo</span>
                    <h1 class="reveal-player-title">Todos vieron su rol</h1>
                    <p class="reveal-privacy-note">
                        Dejen el celular en la mesa antes de empezar la primera ronda de pistas.
                    </p>
                    <button
                        type="button"
                        class="btn-app btn-primary-brand reveal-action-btn mt-2"
                        data-action="start-discussion"
                    >
                        <span>Empezar discusión</span>
                        ${ICONS.arrowRight}
                    </button>
                </section>
            `;
        }

        if (ui.step === 'handoff') {
            return `
                <section class="app-card reveal-handoff-card">
                    <span class="mono-tag">Pasale el celular a</span>
                    <h1 class="reveal-player-title">${escapeHtml(currentPlayer.name)}</h1>
                    <p class="reveal-privacy-note">
                        Asegurate de que nadie más mire la pantalla antes de destapar tu carta.
                    </p>
                    <button
                        type="button"
                        class="btn-app btn-accent-cyan reveal-action-btn mt-2"
                        data-action="confirm-identity"
                    >
                        <span>Soy ${escapeHtml(currentPlayer.name)}</span>
                        ${ICONS.arrowRight}
                    </button>
                </section>
            `;
        }

        const isLocked = ui.step === 'locked';
        const coverClass = isLocked ? 'reveal-cover-card is-locked' : 'reveal-cover-card';
        const cueHtml = isLocked
            ? `<span class="reveal-locked-cue">${ICONS.lock}<span>Rol visto y bloqueado</span></span>`
            : `<span class="reveal-swipe-cue">${ICONS.arrowUp}<span>Deslizá arriba y sostené</span></span>`;

        let nextButtonLabel = '';
        if (isLocked) {
            if (ui.cooldownActive) {
                nextButtonLabel = 'Bloqueando carta...';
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
                        <span class="mono-tag">${isLocked ? 'Completado' : 'Turno de'}</span>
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
                        class="btn-app btn-primary-brand reveal-action-btn"
                        data-action="next-player"
                        ${ui.cooldownActive ? 'disabled' : ''}
                    >
                        <span>${escapeHtml(nextButtonLabel)}</span>
                        ${ui.cooldownActive ? '' : ICONS.arrowRight}
                    </button>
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
        const counterText = `${String(stepNumber).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;

        container.innerHTML = `
            <main class="screen-container reveal-screen no-select">
                <header class="reveal-topbar">
                    <div class="reveal-progress-wrap">
                        <div class="reveal-progress-meta">
                            <span class="mono-tag">${ui.step === 'all_done' ? 'Listos' : 'Revelación'}</span>
                            <span class="reveal-progress-count">${counterText}</span>
                        </div>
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
            // El seguimiento global cubre si falla setPointerCapture.
        }
    }

    function onPointerMove(event) {
        if (!drag.active || event.pointerId !== drag.pointerId) return;
        const coverEl = getCoverElement();
        const deckEl = getDeckElement();
        if (!coverEl) return;

        const rawDelta = event.clientY - drag.startY;
        const offset = Math.max(-drag.maxTravel, Math.min(0, rawDelta));
        coverEl.style.transform = `translateY(${offset}px)`;

        const ratio = Math.min(1, Math.abs(offset) / drag.maxTravel);
        if (deckEl) {
            deckEl.style.setProperty('--peek-progress', ratio.toFixed(3));
            deckEl.classList.toggle('is-threshold-reached', ratio >= PEEK_THRESHOLD_RATIO);
        }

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
