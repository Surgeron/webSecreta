export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 20;
export const MIN_IMPOSTORS = 1;
export const EASTER_EGG_CHANCE = 0.05;

/**
 * Devuelve la cantidad mínima de jugadores necesaria para una cantidad de impostores.
 * Garantiza mayoría estricta de inocentes al inicio: jugadores >= 2 * impostores + 1.
 */
export function getMinPlayersForImpostors(impostors) {
    const count = Math.max(MIN_IMPOSTORS, Math.floor(Number(impostors) || MIN_IMPOSTORS));
    return Math.max(MIN_PLAYERS, count * 2 + 1);
}

/**
 * Devuelve la cantidad máxima de impostores permitida según los jugadores cargados.
 */
export function getMaxImpostorsForPlayers(playerCount) {
    const total = Math.floor(Number(playerCount) || 0);
    if (total < MIN_PLAYERS) {
        return 0;
    }
    return Math.floor((total - 1) / 2);
}

/**
 * Normaliza un nombre de jugador quitando espacios externos.
 */
export function normalizeName(name) {
    return String(name ?? '').trim();
}

/**
 * Valida la configuración antes de iniciar una partida.
 */
export function validateGameConfig({ playerNames, impostorsConfigured, hasWords }) {
    const errors = [];
    const impostors = Number(impostorsConfigured);

    if (!Number.isInteger(impostors) || impostors < MIN_IMPOSTORS) {
        errors.push(`Debe haber al menos ${MIN_IMPOSTORS} impostor.`);
    }

    const normalized = Array.isArray(playerNames) ? playerNames.map(normalizeName) : [];

    if (normalized.some((name) => name.length === 0)) {
        errors.push('Hay jugadores sin nombre.');
    }

    const seen = new Set();
    let hasDuplicates = false;
    for (const name of normalized) {
        if (!name) continue;
        const key = name.toLowerCase();
        if (seen.has(key)) {
            hasDuplicates = true;
            break;
        }
        seen.add(key);
    }

    if (hasDuplicates) {
        errors.push('No puede haber nombres repetidos.');
    }

    if (normalized.length > MAX_PLAYERS) {
        errors.push(`El máximo permitido es de ${MAX_PLAYERS} jugadores.`);
    }

    const validImpostorCount = Number.isInteger(impostors) && impostors >= MIN_IMPOSTORS
        ? impostors
        : MIN_IMPOSTORS;
    const minRequired = getMinPlayersForImpostors(validImpostorCount);

    if (normalized.length < minRequired) {
        const label = validImpostorCount === 1 ? 'impostor' : 'impostores';
        errors.push(`Para ${validImpostorCount} ${label} se necesitan al menos ${minRequired} jugadores.`);
    }

    if (!hasWords) {
        errors.push('No hay palabras disponibles en la categoría elegida.');
    }

    return {
        valid: errors.length === 0,
        errors,
    };
}
