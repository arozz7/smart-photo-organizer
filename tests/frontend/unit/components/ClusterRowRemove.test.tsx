/**
 * @vitest-environment happy-dom
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../../../src/context/ScanContext', () => ({ useScan: () => ({ viewPhoto: vi.fn() }) }));
vi.mock('../../../../src/context/PeopleContext', () => ({ usePeople: () => ({ matchBatch: vi.fn().mockResolvedValue([]) }) }));
vi.mock('../../../../src/hooks/useDynamicGrid', () => ({ useDynamicGrid: () => ({ containerRef: { current: null }, gridStyle: {} }) }));
vi.mock('../../../../src/components/FaceThumbnail', () => ({ default: () => null }));

import ClusterRow from '../../../../src/components/ClusterRow';

const setup = (extra: Record<string, unknown> = {}) => {
    const props = {
        faceIds: [11, 12], index: 0, selectedFaceIds: new Set<number>(), toggleFace: vi.fn(), toggleGroup: vi.fn(),
        fetchFacesByIds: vi.fn().mockResolvedValue([{ id: 11, box: { x: 0, y: 0, width: 1, height: 1 }, file_path: 'a.jpg' }, { id: 12, box: { x: 0, y: 0, width: 1, height: 1 }, file_path: 'a.jpg' }]), onNameGroup: vi.fn(), onIgnoreGroup: vi.fn(), onUngroup: vi.fn(), onOpenNaming: vi.fn(), ...extra,
    };
    render(<ClusterRow {...props} />);
    return props;
};

describe('ClusterRow: Remove (not a face)', () => {
    it('offers Remove for the whole group next to Ignore', async () => {
        const onRemoveGroup = vi.fn();
        setup({ onRemoveGroup });

        fireEvent.click(await screen.findByRole('button', { name: 'Remove: not a face' }));

        expect(onRemoveGroup).toHaveBeenCalledWith([11, 12]);
    });

    it('offers no Remove where the list gives no way to remove (discoveries)', async () => {
        setup();
        await screen.findAllByRole('button'); // the group's actions are there once its faces are loaded

        expect(screen.queryByRole('button', { name: 'Remove: not a face' })).toBeNull();
    });
});
