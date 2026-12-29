import type Database from 'better-sqlite3';
import path from 'node:path';
import logger from '../../logger';
import { DatabaseBackup } from './DatabaseBackup';
import { MigrationRunner } from './MigrationRunner';
import { fileIdentityMigration } from './001_fileIdentity';
import { rematchLogMigration } from './002_rematchLog';
import { faceFlagsMigration } from './003_faceFlags';
import { profileSuggestionLogMigration } from './004_profileSuggestionLog';
import { pictureLogMigration } from './005_pictureLog';
import { verificationIndexesMigration } from './006_verificationIndexes';
import { weakScanAssignmentsMigration } from './007_weakScanAssignments';
import { doubtfulLogMigration } from './008_doubtfulLog';
import { bucketingStatusIndexMigration } from './009_bucketingStatusIndex';
import { embeddingNormMigration } from './010_embeddingNorm';
import { weakSuggestionsMigration } from './011_weakSuggestions';
import { unscannedIndexesMigration } from './012_unscannedIndexes';
import { embeddingRepairMigration } from './013_embeddingRepair';
import { removedFacesMigration } from './014_removedFaces';
import { photoEmbeddingsMigration } from './015_photoEmbeddings';
import type { Migration, MigrationLogger, MigrationResult } from './types';

/**
 * Registry of numbered migrations, applied in ascending `version` order.
 *
 * Add new entries to the END with the next integer version. Each must be additive
 * (new tables / nullable or defaulted columns), synchronous, and transaction-safe:
 * no VACUUM, no PRAGMA foreign_keys changes, no dropping or renaming existing columns.
 *
 * Existing libraries have `user_version = 0` (the frozen legacy baseline predates versioning) until
 * migration 1 runs on first launch of a version that includes it.
 */
export const MIGRATIONS: readonly Migration[] = [fileIdentityMigration, rematchLogMigration, faceFlagsMigration, profileSuggestionLogMigration, pictureLogMigration, verificationIndexesMigration, weakScanAssignmentsMigration, doubtfulLogMigration, bucketingStatusIndexMigration, embeddingNormMigration, weakSuggestionsMigration, unscannedIndexesMigration, embeddingRepairMigration, removedFacesMigration, photoEmbeddingsMigration];

const BACKUP_FOLDER = 'backups';
const BACKUPS_TO_KEEP = 3;

const migrationLogger: MigrationLogger = {
    info: message => logger.info(`[Migrations] ${message}`),
    warn: message => logger.warn(`[Migrations] ${message}`),
    error: message => logger.error(`[Migrations] ${message}`),
};

/**
 * Applies any pending migrations to an open library database, backing it up first.
 * `onStatus` receives human-readable progress (shown on the splash screen); a large library takes
 * a few seconds to back up, and silence would look like a hang.
 */
export async function migrateDatabase(
    db: Database.Database,
    libraryDir: string,
    onStatus?: (status: string) => void,
): Promise<MigrationResult> {
    const backup = new DatabaseBackup(path.join(libraryDir, BACKUP_FOLDER), BACKUPS_TO_KEEP);
    const runner = new MigrationRunner(MIGRATIONS, backup, migrationLogger);
    return runner.run(db, {
        onBackupProgress: percent => onStatus?.(`Backing up your library before upgrading… ${percent}%`),
    });
}
