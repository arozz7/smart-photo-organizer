import type { Migration } from './types';

/**
 * `photo_embeddings`: one vector per photo for search by description (half floats, see `searchModel.ts`). `model` names what
 * made it, so a changed model indexes again. Triggers drop a vector with its photo, and when the file's size or time changes,
 * so no code that edits photos has to know about search.
 */
export const photoEmbeddingsMigration: Migration = {
    version: 15,
    name: 'photo_embeddings',
    up(db) {
        db.exec(`
            CREATE TABLE IF NOT EXISTS photo_embeddings (
                photo_id INTEGER PRIMARY KEY,
                model TEXT NOT NULL,
                vector BLOB NOT NULL
            );
            CREATE TRIGGER IF NOT EXISTS photo_embeddings_photo_deleted AFTER DELETE ON photos
            BEGIN
                DELETE FROM photo_embeddings WHERE photo_id = OLD.id;
            END;
            CREATE TRIGGER IF NOT EXISTS photo_embeddings_file_changed AFTER UPDATE OF file_size, file_mtime ON photos
            WHEN OLD.file_size IS NOT NULL AND (OLD.file_size IS NOT NEW.file_size OR OLD.file_mtime IS NOT NEW.file_mtime)
            BEGIN
                DELETE FROM photo_embeddings WHERE photo_id = OLD.id;
            END;
        `);
    },
};
