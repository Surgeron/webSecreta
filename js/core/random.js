const UINT32_RANGE = 0x100000000;
const POW_2_26 = 0x4000000;
const POW_2_53 = 0x20000000000000;

/**
 * Devuelve un entero uniforme en [0, max) usando Web Crypto con rejection sampling.
 */
export function secureRandomInt(max, rng = null) {
    if (!Number.isInteger(max) || max < 1) {
        throw new RangeError('max debe ser un entero positivo.');
    }
    if (max === 1) {
        return 0;
    }

    if (typeof rng === 'function') {
        return Math.min(max - 1, Math.floor(rng() * max));
    }

    const cryptoApi = globalThis.crypto;
    if (typeof cryptoApi?.getRandomValues === 'function') {
        const limit = UINT32_RANGE - (UINT32_RANGE % max);
        const buffer = new Uint32Array(1);
        let value;

        do {
            cryptoApi.getRandomValues(buffer);
            value = buffer[0];
        } while (value >= limit);

        return value % max;
    }

    return Math.floor(Math.random() * max);
}

/**
 * Devuelve un decimal uniforme en [0, 1) con 53 bits de entropía.
 */
export function secureRandomFloat(rng = null) {
    if (typeof rng === 'function') {
        return rng();
    }

    const cryptoApi = globalThis.crypto;
    if (typeof cryptoApi?.getRandomValues === 'function') {
        const buffer = new Uint32Array(2);
        cryptoApi.getRandomValues(buffer);
        const high = buffer[0] >>> 5;
        const low = buffer[1] >>> 6;
        return (high * POW_2_26 + low) / POW_2_53;
    }

    return Math.random();
}
