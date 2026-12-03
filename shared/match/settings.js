// shared/match/settings.js
// Test overrides for round timings. On the server they come from environment
// variables (e.g. RLGL_DURATION_MS=12000); in the browser there are none.

/** A number from the environment, or undefined */
export function setting(name) {
    const value = Number(globalThis.process?.env?.[name])
    return value > 0 ? value : undefined
}
