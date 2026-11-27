import { mount as mountHome } from './screens/home-screen.js';
import { mount as mountConfig } from './screens/config-screen.js';
import { mount as mountWords } from './screens/words-screen.js';
import { mount as mountReveal } from './screens/reveal-screen.js';
import { escapeHtml } from './screens/ui-helpers.js';
import { getState } from './storage/game-store.js';

function createStubScreen(title) {
    return (container, { navigate }) => {
        container.innerHTML = `
            <main class="screen-container">
                <header class="screen-header">
                    <button type="button" class="btn-app btn-ghost" data-action="back">
                        ← Volver
                    </button>
                    <h1 class="screen-title">${title}</h1>
                </header>

                <section class="app-card text-center py-5">
                    <p class="mb-4 text-muted-soft">
                        Esta pantalla todavía está en construcción.
                    </p>
                    <button type="button" class="btn-app btn-accent-cyan" data-action="home">
                        Volver al inicio
                    </button>
                </section>
            </main>
        `;

        const handleBack = () => navigate('home');
        const btnBack = container.querySelector('[data-action="back"]');
        const btnHome = container.querySelector('[data-action="home"]');

        btnBack?.addEventListener('click', handleBack);
        btnHome?.addEventListener('click', handleBack);

        return () => {
            btnBack?.removeEventListener('click', handleBack);
            btnHome?.removeEventListener('click', handleBack);
        };
    };
}

function mountDiscussionStub(container, { navigate }) {
    const gameState = getState();
    const starter = gameState.players.find((p) => p.id === gameState.startingPlayerId);
    const hasDiscussion = gameState.phase === 'discussion' && Boolean(starter);
    const summaryText = hasDiscussion
        ? `Ronda ${gameState.round}: arranca ${escapeHtml(starter.name)}. La pantalla de discusión y votación se construye en la Parte 4.`
        : 'Esta pantalla todavía está en construcción (Parte 4).';

    container.innerHTML = `
        <main class="screen-container">
            <header class="screen-header">
                <button type="button" class="btn-app btn-ghost" data-action="home">
                    ← Inicio
                </button>
                <h1 class="screen-title">Ronda de discusión</h1>
            </header>

            <section class="app-card text-center py-5">
                <p class="mb-4 text-muted-soft">${summaryText}</p>
                <div class="d-flex justify-content-center gap-3 flex-wrap">
                    <button type="button" class="btn-app btn-accent-cyan" data-action="config">
                        Nueva partida
                    </button>
                    <button type="button" class="btn-app btn-ghost" data-action="home">
                        Volver al inicio
                    </button>
                </div>
            </section>
        </main>
    `;

    const onClick = (event) => {
        const actionEl = event.target.closest('[data-action]');
        if (!actionEl) return;
        navigate(actionEl.dataset.action);
    };

    container.addEventListener('click', onClick);
    return () => container.removeEventListener('click', onClick);
}

const SCREENS = {
    home: mountHome,
    config: mountConfig,
    words: mountWords,
    reveal: mountReveal,
    discussion: mountDiscussionStub,
    voting: createStubScreen('Votación'),
    results: createStubScreen('Resultados'),
};

const appContainer = document.getElementById('app');
let activeCleanup = null;

function updateViewportHeight() {
    const vh = window.innerHeight * 0.01;
    document.documentElement.style.setProperty('--vh', `${vh}px`);
}

function navigate(screenName) {
    const mountScreen = SCREENS[screenName];
    if (!mountScreen || !appContainer) {
        console.error(`Pantalla no encontrada: ${screenName}`);
        return;
    }

    if (typeof activeCleanup === 'function') {
        activeCleanup();
        activeCleanup = null;
    }

    const cleanup = mountScreen(appContainer, { navigate });
    activeCleanup = typeof cleanup === 'function' ? cleanup : null;
}

function bootstrap() {
    updateViewportHeight();
    window.addEventListener('resize', updateViewportHeight);
    window.addEventListener('orientationchange', () => {
        setTimeout(updateViewportHeight, 100);
    });

    navigate('home');
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
} else {
    bootstrap();
}
