/**
 * FaceRepository Unit Tests
 * 
 * Tests the FaceRepository class using an in-memory SQLite database.
 * Following testing-master.md guidelines: Test Behavior, Not Implementation.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
    createTestDatabase,
    closeTestDatabase,
    seedPhoto,
    seedFace,
    seedPerson,
    createTestDescriptor
} from '../../mocks/mockDatabase';
import Database from 'better-sqlite3';

// We need to mock the getDB import before importing FaceRepository
vi.mock('../../../../electron/db', () => ({
    getDB: vi.fn()
}));

import { FaceRepository } from '../../../../electron/data/repositories/FaceRepository';
import { getDB } from '../../../../electron/db';

describe('FaceRepository', () => {
    let db: Database.Database;

    beforeEach(() => {
        // Arrange: Create a fresh in-memory database for each test
        db = createTestDatabase();
        // Make getDB return our test database
        vi.mocked(getDB).mockReturnValue(db);
    });

    afterEach(() => {
        closeTestDatabase();
        vi.clearAllMocks();
    });

    // ==========================================
    // getFacesByIds
    // ==========================================
    describe('getFacesByIds', () => {
        it('should return empty array when given empty ids array', () => {
            // Act
            const result = FaceRepository.getFacesByIds([]);

            // Assert
            expect(result).toEqual([]);
        });

        it('should return faces matching the given ids', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const faceId1 = seedFace(db, photoId, { descriptor: createTestDescriptor(1) });
            const faceId2 = seedFace(db, photoId, { descriptor: createTestDescriptor(2) });
            seedFace(db, photoId); // Face 3, not requested

            // Act
            const result = FaceRepository.getFacesByIds([faceId1, faceId2]);

            // Assert
            expect(result).toHaveLength(2);
            expect(result.map((f: any) => f.id)).toContain(faceId1);
            expect(result.map((f: any) => f.id)).toContain(faceId2);
        });

        it('should parse box_json into box object', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const box = { x: 50, y: 75, width: 100, height: 120 };
            const faceId = seedFace(db, photoId, { box_json: JSON.stringify(box) });

            // Act
            const result = FaceRepository.getFacesByIds([faceId]);

            // Assert
            expect(result[0].box).toEqual(box);
        });

        it('should convert descriptor blob to number array', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const descriptor = createTestDescriptor(42);
            const faceId = seedFace(db, photoId, { descriptor });

            // Act
            const result = FaceRepository.getFacesByIds([faceId]);

            // Assert
            expect(result[0].descriptor).toBeInstanceOf(Array);
            expect(result[0].descriptor).toHaveLength(512);
            expect(typeof result[0].descriptor[0]).toBe('number');
        });
    });

    // ==========================================
    // ignoreFaces
    // ==========================================
    describe('ignoreFaces', () => {
        it('should not throw when given empty array', () => {
            // Act & Assert
            expect(() => FaceRepository.ignoreFaces([])).not.toThrow();
        });

        it('should set is_ignored to 1 for specified faces', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const faceId1 = seedFace(db, photoId, { is_ignored: 0 });
            const faceId2 = seedFace(db, photoId, { is_ignored: 0 });
            const faceId3 = seedFace(db, photoId, { is_ignored: 0 });

            // Act
            FaceRepository.ignoreFaces([faceId1, faceId2]);

            // Assert
            const face1 = db.prepare('SELECT is_ignored FROM faces WHERE id = ?').get(faceId1) as any;
            const face2 = db.prepare('SELECT is_ignored FROM faces WHERE id = ?').get(faceId2) as any;
            const face3 = db.prepare('SELECT is_ignored FROM faces WHERE id = ?').get(faceId3) as any;

            expect(face1.is_ignored).toBe(1);
            expect(face2.is_ignored).toBe(1);
            expect(face3.is_ignored).toBe(0); // Not affected
        });

        it('backfill: pre-existing ignored faces (ignore_source=NULL) should be updated to "user"', () => {
            // Arrange: simulate a pre-104 ignored face with no ignore_source
            const photoId = seedPhoto(db);
            const faceId = seedFace(db, photoId, { is_ignored: 1 });
            // Verify the starting state has NULL ignore_source (as seeded)
            const before = db.prepare('SELECT ignore_source FROM faces WHERE id = ?').get(faceId) as any;
            expect(before.ignore_source).toBeNull();

            // Act: run the Phase 104 backfill SQL (mirrors db.ts migration)
            db.prepare(`
                UPDATE faces SET ignore_source = 'user'
                WHERE is_ignored = 1 AND ignore_source IS NULL
            `).run();

            // Assert
            const after = db.prepare('SELECT ignore_source FROM faces WHERE id = ?').get(faceId) as any;
            expect(after.ignore_source).toBe('user');
        });

        it('backfill: non-ignored faces (is_ignored=0) should not be touched', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const faceId = seedFace(db, photoId, { is_ignored: 0 });

            // Act: run backfill
            db.prepare(`
                UPDATE faces SET ignore_source = 'user'
                WHERE is_ignored = 1 AND ignore_source IS NULL
            `).run();

            // Assert: non-ignored face remains untouched
            const after = db.prepare('SELECT ignore_source FROM faces WHERE id = ?').get(faceId) as any;
            expect(after.ignore_source).toBeNull();
        });

        it('should set ignore_source to "user" when no source provided', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const faceId = seedFace(db, photoId, { is_ignored: 0 });

            // Act
            FaceRepository.ignoreFaces([faceId]);

            // Assert
            const face = db.prepare('SELECT ignore_source FROM faces WHERE id = ?').get(faceId) as any;
            expect(face.ignore_source).toBe('user');
        });

        it('should set ignore_source to "background_verification" when source provided', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const faceId = seedFace(db, photoId, { is_ignored: 0 });

            // Act
            FaceRepository.ignoreFaces([faceId], 'background_verification');

            // Assert
            const face = db.prepare('SELECT ignore_source FROM faces WHERE id = ?').get(faceId) as any;
            expect(face.ignore_source).toBe('background_verification');
        });
    });

    // ==========================================
    // restoreFaces
    // ==========================================
    describe('restoreFaces', () => {
        it('should not throw when given empty array', () => {
            // Act & Assert
            expect(() => FaceRepository.restoreFaces([])).not.toThrow();
        });

        it('should set is_ignored to 0 for specified faces', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const faceId = seedFace(db, photoId, { is_ignored: 1 });

            // Act
            FaceRepository.restoreFaces([faceId]);

            // Assert
            const face = db.prepare('SELECT is_ignored FROM faces WHERE id = ?').get(faceId) as any;
            expect(face.is_ignored).toBe(0);
        });

        it('should assign person_id when provided', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const personId = seedPerson(db, 'Test Person');
            const faceId = seedFace(db, photoId, { is_ignored: 1 });

            // Act
            FaceRepository.restoreFaces([faceId], personId);

            // Assert
            const face = db.prepare('SELECT is_ignored, person_id FROM faces WHERE id = ?').get(faceId) as any;
            expect(face.is_ignored).toBe(0);
            expect(face.person_id).toBe(personId);
        });

        it('should set person_id to null when null is explicitly passed', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const personId = seedPerson(db, 'Test Person');
            const faceId = seedFace(db, photoId, { is_ignored: 1, person_id: personId });

            // Act
            FaceRepository.restoreFaces([faceId], null);

            // Assert
            const face = db.prepare('SELECT person_id FROM faces WHERE id = ?').get(faceId) as any;
            expect(face.person_id).toBeNull();
        });
    });

    // ==========================================
    // getIgnoredFaces
    // ==========================================
    describe('getIgnoredFaces', () => {
        it('should return only ignored faces', () => {
            // Arrange
            const photoId = seedPhoto(db);
            seedFace(db, photoId, { is_ignored: 1 });
            seedFace(db, photoId, { is_ignored: 1 });
            seedFace(db, photoId, { is_ignored: 0 }); // Not ignored

            // Act
            const result = FaceRepository.getIgnoredFaces();

            // Assert
            expect(result.faces).toHaveLength(2);
            expect(result.total).toBe(2);
        });

        it('should paginate results correctly', () => {
            // Arrange
            const photoId = seedPhoto(db);
            for (let i = 0; i < 10; i++) {
                seedFace(db, photoId, { is_ignored: 1 });
            }

            // Act - Get page 2 with 3 items per page
            const result = FaceRepository.getIgnoredFaces(2, 3);

            // Assert
            expect(result.faces).toHaveLength(3);
            expect(result.total).toBe(10);
        });
    });

    // ==========================================
    // getFaceById
    // ==========================================
    describe('getFaceById', () => {
        it('should return null for non-existent face', () => {
            // Act
            const result = FaceRepository.getFaceById(999);

            // Assert
            expect(result).toBeNull();
        });

        it('should return face with parsed box, descriptor, and confidence tier', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const box = { x: 10, y: 20, width: 30, height: 40 };
            const faceId = seedFace(db, photoId, {
                box_json: JSON.stringify(box),
                descriptor: createTestDescriptor(1),
                confidence_tier: 'review',
                match_distance: 0.55
            });

            // Act
            const result = FaceRepository.getFaceById(faceId);

            // Assert
            expect(result).not.toBeNull();
            expect(result!.id).toBe(faceId);
            expect(result!.box).toEqual(box);
            expect(result!.descriptor).toHaveLength(512);
            expect(result!.confidence_tier).toBe('review');
            expect(result!.match_distance).toBe(0.55);
        });
    });

    // ==========================================
    // getFacesByPhoto
    // ==========================================
    describe('getFacesByPhoto', () => {
        it('should return empty array for photo with no faces', () => {
            // Arrange
            const photoId = seedPhoto(db);

            // Act
            const result = FaceRepository.getFacesByPhoto(photoId);

            // Assert
            expect(result).toEqual([]);
        });

        it('should return all non-ignored faces for a photo', () => {
            // Arrange
            const photoId = seedPhoto(db);
            seedFace(db, photoId, { is_ignored: 0 });
            seedFace(db, photoId, { is_ignored: 0 });
            seedFace(db, photoId, { is_ignored: 1 }); // Ignored, should not appear

            // Act
            const result = FaceRepository.getFacesByPhoto(photoId);

            // Assert
            expect(result).toHaveLength(2);
        });

        it('should include person_name when face is assigned to a person', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const personId = seedPerson(db, 'Alice');
            seedFace(db, photoId, { person_id: personId });

            // Act
            const result = FaceRepository.getFacesByPhoto(photoId);

            // Assert
            expect(result[0].person_name).toBe('Alice');
        });
    });

    // ==========================================
    // deleteFaces
    // ==========================================
    describe('deleteFaces', () => {
        it('should not throw when given empty array or null', () => {
            // Act & Assert
            expect(() => FaceRepository.deleteFaces([])).not.toThrow();
        });

        it('should delete specified faces from database', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const faceId1 = seedFace(db, photoId);
            const faceId2 = seedFace(db, photoId);
            const faceId3 = seedFace(db, photoId);

            // Act
            FaceRepository.deleteFaces([faceId1, faceId2]);

            // Assert
            const remaining = db.prepare('SELECT id FROM faces').all() as any[];
            expect(remaining).toHaveLength(1);
            expect(remaining[0].id).toBe(faceId3);
        });
    });

    // ==========================================
    // updateFacePerson
    // ==========================================
    describe('updateFacePerson', () => {
        it('should not throw when given empty array', () => {
            // Act & Assert
            expect(() => FaceRepository.updateFacePerson([], 1)).not.toThrow();
        });

        it('should assign person_id to specified faces', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const personId = seedPerson(db, 'Bob');
            const faceId1 = seedFace(db, photoId);
            const faceId2 = seedFace(db, photoId);
            const faceId3 = seedFace(db, photoId);

            // Act
            FaceRepository.updateFacePerson([faceId1, faceId2], personId);

            // Assert
            const face1 = db.prepare('SELECT person_id FROM faces WHERE id = ?').get(faceId1) as any;
            const face2 = db.prepare('SELECT person_id FROM faces WHERE id = ?').get(faceId2) as any;
            const face3 = db.prepare('SELECT person_id FROM faces WHERE id = ?').get(faceId3) as any;

            expect(face1.person_id).toBe(personId);
            expect(face2.person_id).toBe(personId);
            expect(face3.person_id).toBeNull();
        });
    });

    // ==========================================
    // getUnclusteredFaces
    // ==========================================
    describe('getUnclusteredFaces', () => {
        it('should return faces without person_id', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const personId = seedPerson(db, 'Test');
            seedFace(db, photoId, { descriptor: createTestDescriptor(1), person_id: null });
            seedFace(db, photoId, { descriptor: createTestDescriptor(2), person_id: personId });

            // Act
            const result = FaceRepository.getUnclusteredFaces();

            // Assert
            expect(result.faces).toHaveLength(1);
            expect(result.total).toBe(1);
        });

        it('should exclude ignored faces', () => {
            // Arrange
            const photoId = seedPhoto(db);
            seedFace(db, photoId, { descriptor: createTestDescriptor(1), is_ignored: 0 });
            seedFace(db, photoId, { descriptor: createTestDescriptor(2), is_ignored: 1 });

            // Act
            const result = FaceRepository.getUnclusteredFaces();

            // Assert
            expect(result.faces).toHaveLength(1);
        });

        it('should exclude faces without descriptors', () => {
            // Arrange
            const photoId = seedPhoto(db);
            seedFace(db, photoId, { descriptor: createTestDescriptor(1) });
            seedFace(db, photoId, { descriptor: null });

            // Act
            const result = FaceRepository.getUnclusteredFaces();

            // Assert
            expect(result.faces).toHaveLength(1);
        });

        it('should exclude blurry faces (blur_score < 10)', () => {
            // Arrange
            const photoId = seedPhoto(db);
            seedFace(db, photoId, { descriptor: createTestDescriptor(1), blur_score: 50 }); // Good
            seedFace(db, photoId, { descriptor: createTestDescriptor(2), blur_score: 5 });  // Too blurry

            // Act
            const result = FaceRepository.getUnclusteredFaces();

            // Assert
            expect(result.faces).toHaveLength(1);
        });
    });

    // ==========================================
    // getBlurryFaces
    // ==========================================
    describe('getBlurryFaces', () => {
        it('should return faces with blur_score below threshold', () => {
            // Arrange
            const photoId = seedPhoto(db);
            seedFace(db, photoId, { blur_score: 5 });  // Blurry
            seedFace(db, photoId, { blur_score: 15 }); // Blurry
            seedFace(db, photoId, { blur_score: 50 }); // Clear, should not appear

            // Act
            const result = FaceRepository.getBlurryFaces({ threshold: 20 });

            // Assert
            expect(result.faces).toHaveLength(2);
            expect(result.total).toBe(2);
        });

        it('should filter by personId when provided', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const personId = seedPerson(db, 'Alice');
            seedFace(db, photoId, { blur_score: 5, person_id: personId });
            seedFace(db, photoId, { blur_score: 5, person_id: null });

            // Act
            const result = FaceRepository.getBlurryFaces({ personId, threshold: 20 });

            // Assert
            expect(result.faces).toHaveLength(1);
        });

        it('should exclude ignored faces', () => {
            // Arrange
            const photoId = seedPhoto(db);
            seedFace(db, photoId, { blur_score: 5, is_ignored: 0 });
            seedFace(db, photoId, { blur_score: 5, is_ignored: 1 });

            // Act
            const result = FaceRepository.getBlurryFaces({ threshold: 20 });

            // Assert
            expect(result.faces).toHaveLength(1);
        });
    });

    // ==========================================
    // getAllDescriptors
    // ==========================================
    describe('getAllDescriptors', () => {
        it('should return only faces with descriptors', () => {
            // Arrange
            const photoId = seedPhoto(db);
            seedFace(db, photoId, { descriptor: createTestDescriptor(1) });
            seedFace(db, photoId, { descriptor: createTestDescriptor(2) });
            seedFace(db, photoId, { descriptor: null });

            // Act
            const result = FaceRepository.getAllDescriptors();

            // Assert
            expect(result).toHaveLength(2);
            expect(result[0].descriptor).toHaveLength(512);
        });
    });

    // ==========================================
    // getUnassignedDescriptors
    // ==========================================
    describe('getUnassignedDescriptors', () => {
        it('should return only unassigned, non-ignored faces with descriptors', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const personId = seedPerson(db, 'Named');
            seedFace(db, photoId, { descriptor: createTestDescriptor(1), person_id: null, is_ignored: 0 }); // Include
            seedFace(db, photoId, { descriptor: createTestDescriptor(2), person_id: personId, is_ignored: 0 }); // Exclude (assigned)
            seedFace(db, photoId, { descriptor: createTestDescriptor(3), person_id: null, is_ignored: 1 }); // Exclude (ignored)
            seedFace(db, photoId, { descriptor: null, person_id: null, is_ignored: 0 }); // Exclude (no descriptor)

            // Act
            const result = FaceRepository.getUnassignedDescriptors();

            // Assert
            expect(result).toHaveLength(1);
        });
    });

    // ==========================================
    // Phase 56: VLM Verification Methods
    // ==========================================
    describe('getSuspectFaces', () => {
        it('should return suspect faces ordered by most recent photos', () => {
            // Arrange
            const photoId1 = seedPhoto(db, { created_at: '2024-01-01 10:00:00' });
            const photoId2 = seedPhoto(db, { created_at: '2024-01-02 10:00:00' }); // More recent
            const faceId1 = seedFace(db, photoId1, { entity_type: 'suspect', is_ignored: 0 });
            const faceId2 = seedFace(db, photoId2, { entity_type: 'suspect', is_ignored: 0 });
            seedFace(db, photoId1, { entity_type: 'human', is_ignored: 0 }); // Exclude (not suspect)

            // Act
            const result = FaceRepository.getSuspectFaces(10);

            // Assert
            expect(result).toHaveLength(2);
            expect(result[0].id).toBe(faceId2); // Most recent first
            expect(result[1].id).toBe(faceId1);
        });

        it('should exclude ignored suspect faces', () => {
            // Arrange
            const photoId = seedPhoto(db);
            seedFace(db, photoId, { entity_type: 'suspect', is_ignored: 0 }); // Include
            seedFace(db, photoId, { entity_type: 'suspect', is_ignored: 1 }); // Exclude

            // Act
            const result = FaceRepository.getSuspectFaces(10);

            // Assert
            expect(result).toHaveLength(1);
        });

        it('should respect limit parameter', () => {
            // Arrange
            const photoId = seedPhoto(db);
            for (let i = 0; i < 5; i++) {
                seedFace(db, photoId, { entity_type: 'suspect', is_ignored: 0 });
            }

            // Act
            const result = FaceRepository.getSuspectFaces(3);

            // Assert
            expect(result).toHaveLength(3);
        });
    });

    describe('countSuspectFaces', () => {
        it('should return count of non-ignored suspect faces', () => {
            // Arrange
            const photoId = seedPhoto(db);
            seedFace(db, photoId, { entity_type: 'suspect', is_ignored: 0 });
            seedFace(db, photoId, { entity_type: 'suspect', is_ignored: 0 });
            seedFace(db, photoId, { entity_type: 'suspect', is_ignored: 1 }); // Exclude
            seedFace(db, photoId, { entity_type: 'human', is_ignored: 0 }); // Exclude

            // Act
            const count = FaceRepository.countSuspectFaces();

            // Assert
            expect(count).toBe(2);
        });

        it('should return 0 when no suspect faces exist', () => {
            // Arrange
            const photoId = seedPhoto(db);
            seedFace(db, photoId, { entity_type: 'human', is_ignored: 0 });

            // Act
            const count = FaceRepository.countSuspectFaces();

            // Assert
            expect(count).toBe(0);
        });
    });

    describe('updateFaceEntityType', () => {
        it('should update entity_type for a face', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const faceId = seedFace(db, photoId, { entity_type: 'suspect' });

            // Act
            FaceRepository.updateFaceEntityType(faceId, 'human');

            // Assert
            const face = db.prepare('SELECT entity_type FROM faces WHERE id = ?').get(faceId) as any;
            expect(face.entity_type).toBe('human');
        });
    });

    describe('markFaceAsRejected', () => {
        it('should ignore the face, recorded as the background check and not the user', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const faceId = seedFace(db, photoId, { is_ignored: 0 });

            // Act
            FaceRepository.markFaceAsRejected(faceId);

            // Assert
            const face = db.prepare('SELECT is_ignored, ignore_source FROM faces WHERE id = ?').get(faceId);
            expect(face).toEqual({ is_ignored: 1, ignore_source: 'background_verification' });
        });
    });

    describe('incrementVerificationAttempts', () => {
        it('should increment verification_attempts and return new count', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const faceId = seedFace(db, photoId, { verification_attempts: 0 });

            // Act
            const newCount = FaceRepository.incrementVerificationAttempts(faceId);

            // Assert
            expect(newCount).toBe(1);
            const face = db.prepare('SELECT verification_attempts FROM faces WHERE id = ?').get(faceId) as any;
            expect(face.verification_attempts).toBe(1);
        });

        it('should handle multiple increments', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const faceId = seedFace(db, photoId, { verification_attempts: 2 });

            // Act
            const newCount = FaceRepository.incrementVerificationAttempts(faceId);

            // Assert
            expect(newCount).toBe(3);
        });
    });

    describe('markLowConfidenceAsSuspect', () => {
        it('should mark faces with score < 0.45 as suspect', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const lowConfidenceFaceId = seedFace(db, photoId, { score: 0.40, entity_type: 'human', is_ignored: 0 });
            const highConfidenceFaceId = seedFace(db, photoId, { score: 0.50, entity_type: 'human', is_ignored: 0 });

            // Act
            const updated = FaceRepository.markLowConfidenceAsSuspect();

            // Assert
            expect(updated).toBe(1);
            const lowFace = db.prepare('SELECT entity_type FROM faces WHERE id = ?').get(lowConfidenceFaceId) as any;
            const highFace = db.prepare('SELECT entity_type FROM faces WHERE id = ?').get(highConfidenceFaceId) as any;
            expect(lowFace.entity_type).toBe('suspect');
            expect(highFace.entity_type).toBe('human');
        });

        it('should not mark already ignored faces', () => {
            // Arrange
            const photoId = seedPhoto(db);
            seedFace(db, photoId, { score: 0.40, entity_type: 'human', is_ignored: 1 });

            // Act
            const updated = FaceRepository.markLowConfidenceAsSuspect();

            // Assert
            expect(updated).toBe(0);
        });

        it('should not mark already suspect faces', () => {
            // Arrange
            const photoId = seedPhoto(db);
            seedFace(db, photoId, { score: 0.40, entity_type: 'suspect', is_ignored: 0 });

            // Act
            const updated = FaceRepository.markLowConfidenceAsSuspect();

            // Assert
            expect(updated).toBe(0);
        });
    });

    // ==========================================
    // getOrphanedFaces
    // ==========================================
    describe('getOrphanedFaces', () => {
        it('should return faces matching all orphan criteria', () => {
            // Arrange: face that is entity_type=human, confidence_tier=human,
            // needs_bucketing=0, bucket_id=null, person_id=null, is_ignored=0, descriptor set
            const photoId = seedPhoto(db);
            seedFace(db, photoId, {
                entity_type: 'human',
                confidence_tier: 'human',
                needs_bucketing: 0,
                is_ignored: 0,
                descriptor: createTestDescriptor(1)
            });

            // Act
            const result = FaceRepository.getOrphanedFaces(10);

            // Assert
            expect(result).toHaveLength(1);
        });

        it('should not return faces with a person_id', () => {
            // Arrange
            const photoId = seedPhoto(db);
            const personId = seedPerson(db, 'Known Person');
            seedFace(db, photoId, {
                entity_type: 'human',
                confidence_tier: 'human',
                needs_bucketing: 0,
                is_ignored: 0,
                person_id: personId,
                descriptor: createTestDescriptor(1)
            });

            // Act
            const result = FaceRepository.getOrphanedFaces(10);

            // Assert
            expect(result).toHaveLength(0);
        });

        it('should not return faces with no descriptor', () => {
            // Arrange
            const photoId = seedPhoto(db);
            seedFace(db, photoId, {
                entity_type: 'human',
                confidence_tier: 'human',
                needs_bucketing: 0,
                is_ignored: 0,
                descriptor: null
            });

            // Act
            const result = FaceRepository.getOrphanedFaces(10);

            // Assert
            expect(result).toHaveLength(0);
        });

        it('should not return ignored faces', () => {
            // Arrange
            const photoId = seedPhoto(db);
            seedFace(db, photoId, {
                entity_type: 'human',
                confidence_tier: 'human',
                needs_bucketing: 0,
                is_ignored: 1,
                descriptor: createTestDescriptor(1)
            });

            // Act
            const result = FaceRepository.getOrphanedFaces(10);

            // Assert
            expect(result).toHaveLength(0);
        });

        it('should respect the limit parameter', () => {
            // Arrange
            const photoId = seedPhoto(db);
            for (let i = 0; i < 5; i++) {
                seedFace(db, photoId, {
                    entity_type: 'human',
                    confidence_tier: 'human',
                    needs_bucketing: 0,
                    is_ignored: 0,
                    descriptor: createTestDescriptor(i)
                });
            }

            // Act
            const result = FaceRepository.getOrphanedFaces(3);

            // Assert
            expect(result).toHaveLength(3);
        });

        it('should return faces with confidence_tier=unknown (fresh DB / no FAISS matches yet)', () => {
            // Arrange: high-confidence false positive that was directly accepted as 'human'
            // at scan time — confidence_tier stays 'unknown' because no person was matched
            const photoId = seedPhoto(db);
            seedFace(db, photoId, {
                entity_type: 'human',
                confidence_tier: 'unknown',
                needs_bucketing: 0,
                is_ignored: 0,
                descriptor: createTestDescriptor(1)
            });

            // Act
            const result = FaceRepository.getOrphanedFaces(10);

            // Assert: previously would have returned 0 (confidence_tier='human' filter)
            expect(result).toHaveLength(1);
        });

        it('should not return faces with entity_type=suspect regardless of confidence_tier', () => {
            // Arrange: suspect face that hasn't been VLM-processed yet
            const photoId = seedPhoto(db);
            seedFace(db, photoId, {
                entity_type: 'suspect',
                confidence_tier: 'unknown',
                needs_bucketing: 0,
                is_ignored: 0,
                descriptor: createTestDescriptor(1)
            });

            // Act
            const result = FaceRepository.getOrphanedFaces(10);

            // Assert: orphan pass is only for confirmed-human faces; suspects have their own pipeline
            expect(result).toHaveLength(0);
        });
    });

    // ==========================================
    // countOrphanedFaces
    // ==========================================
    describe('countOrphanedFaces', () => {
        it('should return 0 when no orphan faces exist', () => {
            // Act
            const result = FaceRepository.countOrphanedFaces();

            // Assert
            expect(result).toBe(0);
        });

        it('should count only orphan faces', () => {
            // Arrange: 2 orphans + 1 assigned face
            const photoId = seedPhoto(db);
            const personId = seedPerson(db, 'Known Person');
            seedFace(db, photoId, {
                entity_type: 'human', confidence_tier: 'human',
                needs_bucketing: 0, is_ignored: 0, descriptor: createTestDescriptor(1)
            });
            seedFace(db, photoId, {
                entity_type: 'human', confidence_tier: 'human',
                needs_bucketing: 0, is_ignored: 0, descriptor: createTestDescriptor(2)
            });
            seedFace(db, photoId, {
                entity_type: 'human', confidence_tier: 'human',
                needs_bucketing: 0, is_ignored: 0, person_id: personId,
                descriptor: createTestDescriptor(3)
            });

            // Act
            const result = FaceRepository.countOrphanedFaces();

            // Assert
            expect(result).toBe(2);
        });

        it('should count faces with confidence_tier=unknown as orphans', () => {
            // Arrange: 1 'human' tier + 1 'unknown' tier + 1 'suspect' (excluded)
            const photoId = seedPhoto(db);
            seedFace(db, photoId, {
                entity_type: 'human', confidence_tier: 'human',
                needs_bucketing: 0, is_ignored: 0, descriptor: createTestDescriptor(1)
            });
            seedFace(db, photoId, {
                entity_type: 'human', confidence_tier: 'unknown',
                needs_bucketing: 0, is_ignored: 0, descriptor: createTestDescriptor(2)
            });
            seedFace(db, photoId, {
                entity_type: 'suspect', confidence_tier: 'unknown',
                needs_bucketing: 0, is_ignored: 0, descriptor: createTestDescriptor(3)
            });

            // Act
            const result = FaceRepository.countOrphanedFaces();

            // Assert
            expect(result).toBe(2);
        });
    });
});
