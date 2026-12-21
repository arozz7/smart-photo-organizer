/** The most faces one `faces:remove` call takes (the main process refuses more). */
export const REMOVE_CHUNK_SIZE = 5000

export interface RemoveFacesResult {
    success: boolean
    error?: string
    /** Faces whose data was deleted. */
    removed: number
    /** Faces left alone because they belong to a person or are reference faces. */
    refused: number
}

/** "3 faces were removed" style text for the toast after a removal. */
export function removalMessage({ removed, refused }: Pick<RemoveFacesResult, 'removed' | 'refused'>): string {
    const faces = (count: number) => `${count} ${count === 1 ? 'face' : 'faces'}`
    return `Removed ${faces(removed)}.${refused > 0 ? ` ${faces(refused)} belong${refused === 1 ? 's' : ''} to a person and ${refused === 1 ? 'was' : 'were'} kept.` : ''}`
}

/** Removes faces that are not faces (irreversible), in calls the main process accepts. Stops at the first failure. */
export async function removeFaces(ids: number[]): Promise<RemoveFacesResult> {
    let removed = 0
    let refused = 0
    for (let start = 0; start < ids.length; start += REMOVE_CHUNK_SIZE) {
        try {
            const answer = await window.ipcRenderer.invoke('faces:remove', { ids: ids.slice(start, start + REMOVE_CHUNK_SIZE) }) as
                { success: boolean; error?: string; removed?: number; refused?: number }
            if (!answer?.success) return { success: false, error: answer?.error, removed, refused }
            removed += answer.removed ?? 0
            refused += answer.refused ?? 0
        } catch (error) {
            return { success: false, error: error instanceof Error ? error.message : String(error), removed, refused }
        }
    }
    return { success: true, removed, refused }
}
