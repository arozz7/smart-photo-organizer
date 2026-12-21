/**
 * @vitest-environment happy-dom
 */
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../../../src/context/ScanContext', () => ({ useScan: () => ({ viewPhoto: vi.fn() }) }));
const { matchBatch } = vi.hoisted(() => ({ matchBatch: vi.fn().mockResolvedValue([]) }));
vi.mock('../../../../src/context/PeopleContext', () => ({ usePeople: () => ({ matchBatch }) }));
vi.mock('../../../../src/hooks/useDynamicGrid', () => ({ useDynamicGrid: () => ({ containerRef: { current: null }, gridStyle: {} }) }));
vi.mock('../../../../src/components/FaceThumbnail', () => ({ default: () => null }));

import ClusterRow from '../../../../src/components/ClusterRow';

const setup = (extra: Record<string, unknown> = {}) => {
    const props = {
        faceIds: [11, 12], index: 0, selectedFaceIds: new Set<number>(), toggleFace: vi.fn(), toggleGroup: vi.fn(),
        fetchFacesByIds: vi.fn().mockResolvedValue([{ id: 11, box: { x: 0, y: 0, width: 1, height: 1 }, file_path: 'a.jpg', descriptor: [0.1, 0.2], pose_yaw: 0 }, { id: 12, box: { x: 0, y: 0, width: 1, height: 1 }, file_path: 'a.jpg', descriptor: [0.1, 0.2], pose_yaw: 0 }]), onNameGroup: vi.fn(), onIgnoreGroup: vi.fn(), onUngroup: vi.fn(), onOpenNaming: vi.fn(), ...extra,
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

describe('ClusterRow without naming (a list that only reviews faces)', () => {
    const noNaming = { onNameGroup: undefined, onUngroup: undefined, onOpenNaming: undefined };

    it('offers no Name button and does not look for a person to suggest', async () => {
        matchBatch.mockClear();
        setup();
        expect(await screen.findByRole('button', { name: 'Name' })).toBeInTheDocument();
        await vi.waitFor(() => expect(matchBatch).toHaveBeenCalled());
        cleanup();
        matchBatch.mockClear();

        setup(noNaming);
        await screen.findByRole('button', { name: 'Ignore' });

        expect(screen.queryByRole('button', { name: 'Name' })).toBeNull();
        expect(matchBatch).not.toHaveBeenCalled();
    });

    it('still offers Ignore', async () => {
        const onIgnoreGroup = vi.fn();
        setup({ ...noNaming, onIgnoreGroup });

        fireEvent.click(await screen.findByRole('button', { name: /Ignore/ }));

        expect(onIgnoreGroup).toHaveBeenCalledWith([11, 12]);
    });
});
