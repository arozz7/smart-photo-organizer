import { promises as fs } from 'node:fs';
import path from 'node:path';
import logger from './logger';
import { getDB } from './db';
import { ConfigService } from './core/services/ConfigService';
import { collectImageFiles } from './scanning/collectImageFiles';
import { processFile, type ProcessOptions, type ScannedPhoto } from './scanning/processFile';
import { ScanStatements } from './scanning/ScanStatements';
import { mapWithConcurrency } from './utils/mapWithConcurrency';
import { createProgressReporter, type ScanProgress } from './scanning/scanProgress';

export interface ScanOptions extends ProcessOptions {
    /** Files processed at once (previews, metadata and hashing overlap; DB writes stay synchronous). Defaults to the scanner setting. */
    concurrency?: number;
}

/**
 * Processes `files` with bounded concurrency. Results keep input order; files that could not be
 * stored (or failed unexpectedly) are dropped so one bad file never aborts the scan.
 */
async function processAll(
    files: string[],
    libraryPath: string,
    options: ScanOptions,
    onSettled: (file: string, photo: ScannedPhoto | null) => void,
): Promise<ScannedPhoto[]> {
    const previewDir = path.join(libraryPath, 'previews');
    await fs.mkdir(previewDir, { recursive: true });

    const statements = new ScanStatements(getDB());
    const results = await mapWithConcurrency(
        files,
        options.concurrency ?? ConfigService.getScannerSettings().concurrency,
        async (file): Promise<ScannedPhoto | null> => {
            try {
                return await processFile(file, previewDir, statements, options);
            } catch (e) {
                logger.error(`Failed to process file: ${file}`, e);
                return null;
            }
        },
        (index, photo) => onSettled(files[index], photo),
    );

    return results.filter((photo): photo is ScannedPhoto => photo !== null);
}

export async function scanFiles(filePaths: string[], libraryPath: string, onProgress?: (progress: ScanProgress) => void, options: ScanOptions = {}) {
    logger.info(`Scanning ${filePaths.length} specific files...`);

    // Only files that still exist are processed
    const existing: string[] = [];
    for (const filePath of filePaths) {
        try {
            await fs.access(filePath);
            existing.push(filePath);
        } catch (e) {
            logger.error(`Failed to process specific file: ${filePath}`, e);
        }
    }

    const progress = createProgressReporter(existing.length, onProgress ?? (() => undefined));
    const photos = await processAll(existing, libraryPath, options, file => progress.advance(file));

    progress.finish();
    return photos;
}

export async function scanDirectory(dirPath: string, libraryPath: string, onProgress?: (progress: ScanProgress) => void, options: ScanOptions = {}) {
    onProgress?.({ phase: 'collecting', done: 0, total: 0, folder: '' });
    const { files, totalFiles, skipped } = await collectImageFiles(dirPath);

    const progress = createProgressReporter(files.length, onProgress ?? (() => undefined));
    const photos = await processAll(files, libraryPath, options, file => progress.advance(file));

    progress.finish();
    logger.info(`[Scanner] Scanning Finished. Details: Total=${totalFiles}, Images=${files.length}, Returned=${photos.length}, Skipped=${JSON.stringify(skipped)}`);
    return photos;
}
