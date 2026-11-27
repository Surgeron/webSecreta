import { createInitialState } from '../core/game-engine.js';
import { normalizeName } from '../core/rules.js';

const PLAYERS_STORAGE_KEY = 'impostor_v4_players';
const CONFIG_STORAGE_KEY = 'impostor_v4_config';

let currentState = createInitialState();
const listeners = new Set();

function notify() {
    for (const listener of listeners) {
        listener(currentState);
    }
}

export function getState() {
    return currentState;
}

export function setState(nextState) {
    currentState = nextState;
    notify();
    return currentState;
}

export function updateState(updater) {
    return setState(updater(currentState));
}

export function resetState() {
    return setState(createInitialState());
}

export function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function getSavedPlayers() {
    try {
        const raw = globalThis.localStorage?.getItem(PLAYERS_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.map(normalizeName).filter(Boolean);
    } catch {
        return [];
    }
}

export function saveRecentPlayers(names) {
    try {
        const cleanNames = Array.isArray(names)
            ? names.map(normalizeName).filter(Boolean)
            : [];
        globalThis.localStorage?.setItem(PLAYERS_STORAGE_KEY, JSON.stringify(cleanNames));
    } catch {
        // Ignorar errores de almacenamiento (modo privado o cuota llena).
    }
}

export function getSavedConfig() {
    try {
        const raw = globalThis.localStorage?.getItem(CONFIG_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
        return null;
    }
}

export function saveConfig(partialConfig) {
    try {
        const current = getSavedConfig() || {};
        const next = { ...current, ...partialConfig };
        globalThis.localStorage?.setItem(CONFIG_STORAGE_KEY, JSON.stringify(next));
    } catch {
        // Ignorar errores de almacenamiento.
    }
}
