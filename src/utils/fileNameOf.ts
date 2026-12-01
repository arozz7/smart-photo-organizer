/** The file name of a scanned photo, or its number when no path was recorded. */
export const fileNameOf = (record: { file_path: string | null; photo_id: number }) =>
    record.file_path?.split(/[/\\]/).pop() || `Photo #${record.photo_id}`
