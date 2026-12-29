/** The WHERE clause of the simple photo filter. `file_type` needs the EXTNAME function registered on the connection. */
export function buildPhotoWhere(filter: any): { whereClause: string; params: any[] } {
    const params: any[] = [];
    const conditions: string[] = [];

    if (filter.folder) {
        conditions.push('file_path LIKE ?');
        params.push(`${filter.folder}%`);
    }
    if (filter.search) {
        conditions.push('file_path LIKE ?');
        params.push(`%${filter.search}%`);
    }
    if (filter.tag) {
        conditions.push('id IN (SELECT photo_id FROM photo_tags pt JOIN tags t ON pt.tag_id = t.id WHERE t.name = ?)');
        params.push(filter.tag);
    }
    // Every chosen person has to be in the photo.
    for (const personId of filter.people ?? []) {
        conditions.push('id IN (SELECT photo_id FROM faces WHERE person_id = ?)');
        params.push(personId);
    }
    if (filter.untagged === 'untagged') {
        conditions.push('id IN (SELECT photo_id FROM faces WHERE person_id IS NULL)');
    }

    // --- Extended filters (Phase: Advanced Filtering) ---
    // Photo sharpness (photos.blur_score via Variance of Laplacian): higher = sharper
    if (filter.blurScoreMin !== undefined) {
        conditions.push('blur_score IS NOT NULL AND blur_score >= ?');
        params.push(filter.blurScoreMin);
    }
    if (filter.blurScoreMax !== undefined) {
        conditions.push('blur_score IS NOT NULL AND blur_score <= ?');
        params.push(filter.blurScoreMax);
    }
    if (filter.dateFrom) {
        conditions.push('date_taken >= ?');
        params.push(filter.dateFrom);
    }
    if (filter.dateTo) {
        conditions.push('date_taken <= ?');
        params.push(filter.dateTo);
    }
    if (filter.year !== undefined) {
        conditions.push("strftime('%Y', date_taken) = ?");
        params.push(String(filter.year));
    }
    if (filter.month !== undefined) {
        conditions.push("strftime('%m', date_taken) = ?");
        params.push(String(filter.month).padStart(2, '0'));
    }
    if (filter.camera) {
        conditions.push("json_extract(metadata_json, '$.Model') = ?");
        params.push(filter.camera);
    }
    if (filter.fileType) {
        conditions.push('EXTNAME(file_path) = ?');
        params.push(filter.fileType.toLowerCase());
    }
    if (filter.hasFaces === true) {
        conditions.push('id IN (SELECT DISTINCT photo_id FROM faces WHERE is_ignored = 0)');
    } else if (filter.hasFaces === false) {
        conditions.push('id NOT IN (SELECT DISTINCT photo_id FROM faces WHERE is_ignored = 0)');
    }
    if (filter.faceQualityMin !== undefined) {
        conditions.push('id IN (SELECT DISTINCT photo_id FROM faces WHERE face_quality >= ? AND is_ignored = 0)');
        params.push(filter.faceQualityMin);
    }
    if (filter.frontalFacesOnly) {
        conditions.push('id IN (SELECT DISTINCT photo_id FROM faces WHERE ABS(pose_yaw) < 30 AND ABS(pose_pitch) < 30 AND is_ignored = 0)');
    }
    if (filter.unnamedFacesOnly) {
        conditions.push('id IN (SELECT DISTINCT photo_id FROM faces WHERE person_id IS NULL AND is_ignored = 0)');
    }
    if (filter.confidenceTier) {
        conditions.push('id IN (SELECT DISTINCT photo_id FROM faces WHERE confidence_tier = ? AND is_ignored = 0)');
        params.push(filter.confidenceTier);
    }

    let whereClause = '';
    if (conditions.length > 0) {
        whereClause = ' WHERE ' + conditions.join(' AND ');
    }

    return { whereClause, params };
}
