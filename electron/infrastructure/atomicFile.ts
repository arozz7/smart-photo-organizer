/**
 * Writes a file under a temporary name and renames it into place, so an interrupted write leaves the old file (or none),
 * never half of the new one.
 */
import * as fs from 'node:fs';

const RENAME_ATTEMPTS = 5;
const RENAME_RETRY_MS = 20;

let writes = 0;
const temporaryName = (filePath: string) => `${filePath}.${process.pid}-${++writes}.tmp`;

/** Windows refuses a rename while another program (a virus scanner, for instance) briefly holds the target open. */
function worthRetrying(error: unknown, attempt: number): boolean {
    const code = (error as NodeJS.ErrnoException).code ?? '';
    return attempt < RENAME_ATTEMPTS && ['EPERM', 'EACCES', 'EBUSY'].includes(code);
}

export function writeFileAtomicallySync(filePath: string, data: string | Buffer): void {
    const temporary = temporaryName(filePath);
    try {
        fs.writeFileSync(temporary, data);
        for (let attempt = 1; ; attempt++) {
            try {
                fs.renameSync(temporary, filePath);
                return;
            } catch (error) {
                if (!worthRetrying(error, attempt)) throw error;
                Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, RENAME_RETRY_MS);
            }
        }
    } catch (error) {
        try { fs.rmSync(temporary, { force: true }); } catch { /* nothing to clean */ }
        throw error;
    }
}

/** Like writeFileAtomicallySync, for content that `write` produces at the path it is given. */
export async function replaceFile(filePath: string, write: (temporaryPath: string) => Promise<unknown>): Promise<void> {
    const temporary = temporaryName(filePath);
    try {
        await write(temporary);
        for (let attempt = 1; ; attempt++) {
            try {
                await fs.promises.rename(temporary, filePath);
                return;
            } catch (error) {
                if (!worthRetrying(error, attempt)) throw error;
                await new Promise(resolve => setTimeout(resolve, RENAME_RETRY_MS));
            }
        }
    } catch (error) {
        try { await fs.promises.unlink(temporary); } catch { /* nothing to clean */ }
        throw error;
    }
}
