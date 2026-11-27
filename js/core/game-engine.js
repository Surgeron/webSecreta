import { secureRandomFloat, secureRandomInt } from './random.js';
import {
    EASTER_EGG_CHANCE,
    normalizeName,
    validateGameConfig,
} from './rules.js';

/**
 * Mezcla un arreglo con Fisher-Yates usando azar criptográfico sin mutar el original.
 */
export function shuffle(items, rng = null) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = secureRandomInt(i + 1, rng);
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

/**
 * Crea el estado base de la aplicación fuera de partida.
 */
export function createInitialState() {
    return {
        phase: 'config',
        config: {
            categoryMode: 'all',
            categoryId: null,
            categoryName: 'Todas',
            impostorsConfigured: 1,
        },
        secretWord: null,
        wordCategoryName: null,
        isEasterEgg: false,
        players: [],
        revealIndex: 0,
        round: 1,
        startingPlayerId: null,
        eliminatedOrder: [],
        lastEliminatedId: null,
        winner: null,
    };
}

function pickFromPool(words, excludeWord, rng = null) {
    if (words.length === 0) {
        return null;
    }

    const excludedKey = excludeWord ? String(excludeWord).trim().toLowerCase() : '';
    const pool = excludedKey && words.length > 1
        ? words.filter((word) => word.toLowerCase() !== excludedKey)
        : words;
    const candidates = pool.length > 0 ? pool : words;

    return candidates[secureRandomInt(candidates.length, rng)];
}

/**
 * Elige una palabra al azar con distribución uniforme.
 * En modo 'all' junta todas las palabras deduplicadas y oculta la categoría.
 */
export function pickUniformWord(
    categories,
    { categoryMode, categoryId, excludeWord = null },
    rng = null,
) {
    if (!Array.isArray(categories) || categories.length === 0) {
        return null;
    }

    if (categoryMode === 'single') {
        const category = categories.find((item) => item.id === categoryId);
        const words = Array.isArray(category?.words)
            ? category.words.map((word) => String(word).trim()).filter(Boolean)
            : [];

        const chosen = pickFromPool(words, excludeWord, rng);
        if (!chosen) {
            return null;
        }

        return {
            word: chosen,
            categoryName: category.name ?? null,
        };
    }

    const uniqueWords = [];
    const seen = new Set();

    for (const category of categories) {
        if (!Array.isArray(category?.words)) continue;
        for (const rawWord of category.words) {
            const cleanWord = String(rawWord).trim();
            if (!cleanWord) continue;
            const key = cleanWord.toLowerCase();
            if (!seen.has(key)) {
                seen.add(key);
                uniqueWords.push(cleanWord);
            }
        }
    }

    const chosen = pickFromPool(uniqueWords, excludeWord, rng);
    if (!chosen) {
        return null;
    }

    return {
        word: chosen,
        categoryName: null,
    };
}

/**
 * Inicia una partida nueva sorteando roles y el posible easter egg.
 */
export function startMatch({
    playerNames,
    config,
    wordSelection,
    rng = null,
    forceEasterEgg = null,
}) {
    const impostorsConfigured = Math.floor(Number(config?.impostorsConfigured));
    const hasWords = Boolean(wordSelection?.word);

    const validation = validateGameConfig({
        playerNames,
        impostorsConfigured,
        hasWords,
    });

    if (!validation.valid) {
        throw new Error(validation.errors[0]);
    }

    const cleanNames = playerNames.map(normalizeName);
    const isEasterEgg = forceEasterEgg !== null
        ? Boolean(forceEasterEgg)
        : secureRandomFloat(rng) < EASTER_EGG_CHANCE;

    let players;
    let secretWord = null;
    let wordCategoryName = null;

    if (isEasterEgg) {
        players = cleanNames.map((name, index) => ({
            id: `p_${index + 1}`,
            name,
            role: 'impostor',
            alive: true,
            hasSeenRole: false,
        }));
    } else {
        const roleDeck = cleanNames.map((_, index) => (
            index < impostorsConfigured ? 'impostor' : 'innocent'
        ));
        const shuffledRoles = shuffle(roleDeck, rng);

        players = cleanNames.map((name, index) => ({
            id: `p_${index + 1}`,
            name,
            role: shuffledRoles[index],
            alive: true,
            hasSeenRole: false,
        }));

        secretWord = wordSelection.word;
        wordCategoryName = config?.categoryMode === 'single'
            ? (wordSelection.categoryName ?? config?.categoryName ?? null)
            : null;
    }

    return {
        phase: 'reveal',
        config: {
            categoryMode: config?.categoryMode === 'single' ? 'single' : 'all',
            categoryId: config?.categoryMode === 'single' ? (config?.categoryId ?? null) : null,
            categoryName: config?.categoryMode === 'single'
                ? (config?.categoryName ?? wordCategoryName ?? 'Categoría')
                : 'Todas',
            impostorsConfigured,
        },
        secretWord,
        wordCategoryName,
        isEasterEgg,
        players,
        revealIndex: 0,
        round: 1,
        startingPlayerId: null,
        eliminatedOrder: [],
        lastEliminatedId: null,
        winner: null,
    };
}

/**
 * Marca al jugador actual de la revelación como visto.
 */
export function markCurrentPlayerSeen(state) {
    const current = state.players[state.revealIndex];
    if (!current || current.hasSeenRole) {
        return state;
    }

    const players = state.players.map((player, index) => (
        index === state.revealIndex ? { ...player, hasSeenRole: true } : player
    ));

    return { ...state, players };
}

/**
 * Sortea un jugador vivo para empezar la ronda de pistas.
 */
export function pickStartingPlayer(state, { excludeCurrent = false, rng = null } = {}) {
    const alivePlayers = state.players.filter((player) => player.alive);
    if (alivePlayers.length === 0) {
        return { ...state, startingPlayerId: null };
    }

    const candidates = excludeCurrent && alivePlayers.length > 1 && state.startingPlayerId
        ? alivePlayers.filter((player) => player.id !== state.startingPlayerId)
        : alivePlayers;

    const chosen = candidates[secureRandomInt(candidates.length, rng)];
    return {
        ...state,
        startingPlayerId: chosen.id,
    };
}

/**
 * Avanza al siguiente jugador durante la revelación o pasa a discusión al terminar.
 */
export function advanceReveal(state, rng = null) {
    if (state.revealIndex < state.players.length - 1) {
        return {
            ...state,
            revealIndex: state.revealIndex + 1,
        };
    }

    return pickStartingPlayer(
        {
            ...state,
            phase: 'discussion',
        },
        { rng },
    );
}

/**
 * Cambia de la fase de discusión a la de votación.
 */
export function goToVoting(state) {
    return {
        ...state,
        phase: 'voting',
    };
}

/**
 * Vuelve desde votación a la fase de discusión.
 */
export function goBackToDiscussion(state) {
    return {
        ...state,
        phase: 'discussion',
    };
}

/**
 * Elimina a un jugador vivo y evalúa si la partida continúa o terminó.
 */
export function eliminatePlayer(state, playerId) {
    const target = state.players.find((player) => player.id === playerId && player.alive);
    if (!target) {
        throw new Error('El jugador no existe o ya fue eliminado.');
    }

    const players = state.players.map((player) => (
        player.id === playerId ? { ...player, alive: false } : player
    ));
    const eliminatedOrder = [...state.eliminatedOrder, playerId];

    const alivePlayers = players.filter((player) => player.alive);
    const aliveImpostors = alivePlayers.filter((player) => player.role === 'impostor').length;
    const aliveInnocents = alivePlayers.filter((player) => player.role === 'innocent').length;

    let phase = 'round_result';
    let winner = null;

    if (state.isEasterEgg) {
        if (alivePlayers.length <= state.config.impostorsConfigured * 2) {
            phase = 'game_over';
            winner = 'easter_egg';
        }
    } else if (aliveImpostors === 0) {
        phase = 'game_over';
        winner = 'innocents';
    } else if (aliveImpostors >= aliveInnocents) {
        phase = 'game_over';
        winner = 'impostors';
    }

    return {
        ...state,
        phase,
        players,
        eliminatedOrder,
        lastEliminatedId: playerId,
        winner,
    };
}

/**
 * Arranca la siguiente ronda sorteando quién empieza entre los sobrevivientes.
 */
export function startNextRound(state, rng = null) {
    return pickStartingPlayer(
        {
            ...state,
            phase: 'discussion',
            round: state.round + 1,
            lastEliminatedId: null,
        },
        { rng },
    );
}

/**
 * Resume el resultado de la última eliminación para la UI.
 */
export function getRoundOutcomeSummary(state) {
    const eliminatedPlayer = state.players.find(
        (player) => player.id === state.lastEliminatedId,
    ) ?? null;
    const alivePlayers = state.players.filter((player) => player.alive);

    return {
        eliminatedPlayer,
        aliveCount: alivePlayers.length,
        aliveImpostors: alivePlayers.filter((player) => player.role === 'impostor').length,
        aliveInnocents: alivePlayers.filter((player) => player.role === 'innocent').length,
        showFakeError: Boolean(state.isEasterEgg && state.phase === 'round_result'),
        winner: state.winner,
    };
}
