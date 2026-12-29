/** Every half float's value, so a stored vector can be read without converting it first. */
const VALUES = (() => {
    const values = new Float32Array(65536);
    for (let bits = 0; bits < values.length; bits++) {
        const sign = bits & 0x8000 ? -1 : 1;
        const exponent = (bits >> 10) & 0x1f;
        const fraction = bits & 0x3ff;
        values[bits] = exponent === 0 ? sign * fraction * 2 ** -24
            : exponent === 31 ? 0 // not a number or infinity: an embedding has neither
                : sign * (1 + fraction / 1024) * 2 ** (exponent - 15);
    }
    return values;
})();

/** A function that scores stored (little-endian half float) vectors against the query: their dot product. */
export function halfFloatScorer(query: Float32Array): (stored: Buffer) => number {
    return stored => {
        if (stored.length !== query.length * 2) return -Infinity;
        let score = 0;
        for (let i = 0; i < query.length; i++) score += query[i] * VALUES[stored[i * 2] | (stored[i * 2 + 1] << 8)];
        return score;
    };
}
