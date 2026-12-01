/**
 * The release that holds the AI runtime files. Not the app's own version: most app versions publish no runtime.
 * Change it only when a new runtime has been published under a new release.
 */
const AI_RUNTIME_RELEASE = 'v0.8.1';

/** Download address without the part number: the engine fetches `<address>.001`, `.002` and so on. */
const RELEASED_ADDRESS = `https://github.com/arozz7/smart-photo-organizer/releases/download/${AI_RUNTIME_RELEASE}/ai-runtime-win-x64.zip`;

/** Where to download the AI runtime from: the address saved in the settings, or the released one. */
export function aiRuntimeAddress(savedAddress?: string): string {
    return savedAddress?.trim() || RELEASED_ADDRESS;
}
