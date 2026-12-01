/**
 * Saves what the engine found in a photo. The faces, the photo's values, its tags and the record that it was scanned
 * are written in one step: a photo counts as scanned only when all of it was saved.
 */
import path from 'node:path';
import logger from '../../logger';
import { getDB } from '../../db';
import { PhotoRepository } from '../../data/repositories/PhotoRepository';
import { PendingRescanRepository } from '../../data/repositories/PendingRescanRepository';
import { RequestNotAnswered } from '../interfaces/RequestNotAnswered';
import { FaceService } from './FaceService';
import { isEngineUnable } from './engineUnable';
import { fileExists } from '../../utils/fileExists';

/** The engine answered, but saving its answer failed. Nothing of it was saved. */
export class AnalysisNotSaved extends Error {
    constructor(photoId: number, cause: unknown) {
        super(`The analysis of photo ${photoId} could not be saved: ${cause instanceof Error ? cause.message : String(cause)}`);
        this.name = 'AnalysisNotSaved';
    }
}

export interface AnalysisAnswer {
    photoId?: number;
    filePath?: string;
    faces?: unknown[];
    width?: number;
    height?: number;
    tags?: string[];
    description?: string;
    phash?: string;
    globalBlurScore?: number | null;
    metrics?: { scan?: number; total?: number; tag?: number };
    scanMode?: string;
    payload?: { scanMode?: string };
    error?: string;
}

export async function saveAnalysisResult(
    answer: AnalysisAnswer,
    request: { cleanRescan?: boolean; scanMode?: string; filePath?: string },
    engine: unknown,
): Promise<void> {
    const photoId = answer.photoId as number;
    if (answer.error) {
        // An engine that could not work, or a file that cannot be reached (its drive not connected), says nothing about
        // the photo: it stays unscanned.
        if (isEngineUnable(answer.error)) return;
        if (request.filePath !== undefined && !(await fileExists(request.filePath))) return;
        recordFailure(answer, request.scanMode, answer.error);
        return;
    }

    const replaceExisting = request.cleanRescan === true && Array.isArray(answer.faces);
    const saveRest = () => {
        savePhotoValues(photoId, answer);
        if (answer.tags && answer.tags.length > 0) PhotoRepository.addTags(photoId, answer.tags);
        recordScan(answer, request.scanMode);
        if (replaceExisting) PendingRescanRepository.remove(photoId);
    };

    try {
        if (replaceExisting || (answer.faces?.length ?? 0) > 0) {
            await FaceService.processAnalysisResult(photoId, answer.faces as never, answer.width as number, answer.height as number, engine, {
                ...sessionOf(answer),
                replaceExisting,
                alsoSave: saveRest,
            });
        } else {
            getDB().transaction(saveRest)();
        }
    } catch (error) {
        if (error instanceof RequestNotAnswered) throw error; // closing or no engine: the photo is simply still unscanned
        logger.error(`[AnalysisResultSaver] Saving the analysis of photo ${photoId} failed:`, error);
        const failure = new AnalysisNotSaved(photoId, error);
        recordFailure(answer, request.scanMode, failure.message);
        throw failure;
    }
}

function savePhotoValues(photoId: number, answer: AnalysisAnswer): void {
    PhotoRepository.updatePhoto(photoId, {
        blur_score: answer.globalBlurScore ?? undefined,
        description: answer.description || undefined,
        phash: answer.phash || undefined,
    });
}

function recordScan(answer: AnalysisAnswer, scanMode: string | undefined, error?: string): void {
    const metrics = answer.metrics ?? {};
    PhotoRepository.recordScanHistory({
        photoId: answer.photoId as number,
        filePath: answer.filePath || '',
        scanMs: metrics.scan || metrics.total || 0,
        tagMs: metrics.tag || 0,
        faceCount: answer.faces?.length ?? 0,
        scanMode: scanMode || answer.payload?.scanMode || answer.scanMode || 'FAST',
        status: error ? 'error' : 'success',
        error,
    });
}

/** Records why a photo could not be scanned. That note failing too must not hide the failure itself. */
function recordFailure(answer: AnalysisAnswer, scanMode: string | undefined, error: string): void {
    try {
        recordScan(answer, scanMode, error);
    } catch (recordingError) {
        logger.error(`[AnalysisResultSaver] Could not record the failed scan of photo ${answer.photoId}:`, recordingError);
    }
}

/** The folder and date the photo belongs to, used to match faces of the same occasion. */
function sessionOf(answer: AnalysisAnswer): { sessionFolder?: string; sessionDate?: string } {
    const sessionFolder = answer.filePath ? path.dirname(answer.filePath) : undefined;
    let sessionDate: string | undefined;
    try {
        const photo = PhotoRepository.getPhotoById(answer.photoId as number);
        if (photo?.metadata_json) {
            const meta = JSON.parse(photo.metadata_json);
            const taken = meta.DateTimeOriginal || meta.CreateDate || meta.MediaCreateDate; // common EXIF date fields
            sessionDate = typeof taken === 'string' ? taken.split(' ')[0].replace(/:/g, '-') : taken;
        }
    } catch { /* unreadable metadata: no session date */ }
    return { sessionFolder, sessionDate };
}
