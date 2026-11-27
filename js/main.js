import { mount as mountHome } from './screens/home-screen.js';
import { mount as mountConfig } from './screens/config-screen.js';
import { mount as mountWords } from './screens/words-screen.js';
import { mount as mountReveal } from './screens/reveal-screen.js';
import { mount as mountDiscussion } from './screens/discussion-screen.js';
import { mount as mountVoting } from './screens/voting-screen.js';
import { mount as mountResults } from './screens/results-screen.js';

const SCREENS = {
    home: mountHome,
    config: mountConfig,
    words: mountWords,
    reveal: mountReveal,
    discussion: mountDiscussion,
    voting: mountVoting,
    results: mountResults,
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

    try {
        window.scrollTo({ top: 0, behavior: 'instant' });
    } catch {
        window.scrollTo(0, 0);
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
