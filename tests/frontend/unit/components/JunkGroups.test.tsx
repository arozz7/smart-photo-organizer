/**
 * @vitest-environment happy-dom
 */
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../../../src/components/ClusterList', () => ({
    default: ({ clusters, handleIgnoreGroup, handleRemoveGroup, handleNameGroup }: { clusters: { faces: number[] }[]; handleIgnoreGroup: (ids: number[]) => void; handleRemoveGroup: (ids: number[]) => void; handleNameGroup?: unknown }) => (
        <div>
            {clusters.map(c => (
                <div key={c.faces[0]}>
                    <span>GROUP {c.faces.join(',')}</span>
                    <button onClick={() => handleIgnoreGroup(c.faces)}>ignore group {c.faces[0]}</button>
                    <button onClick={() => handleRemoveGroup(c.faces)}>remove group {c.faces[0]}</button>
                    {handleNameGroup && <span>NAMING OFFERED</span>}
                </div>
            ))}
        </div>
    ),
}));
vi.mock('../../../../src/components/ConfirmationModal', () => ({
    default: ({ open, description, confirmLabel, onConfirm }: { open: boolean; description: string; confirmLabel: string; onConfirm: () => void }) => open ? <div role="dialog">{description}<button onClick={onConfirm}>{confirmLabel}</button></div> : null,
}));

import JunkGroups from '../../../../src/components/JunkGroups';

function ctrl(extra: Record<string, unknown> = {}, selected: number[] = []) {
    return {
        ready: true, loading: false, busy: false, minShare: 0.8, setMinShare: vi.fn(),
        groups: [{ faceIds: [1, 2], share: 1 }, { faceIds: [3, 4, 5], share: 0.8 }], faceCount: 5,
        ignoreFaces: vi.fn(), removeFaces: vi.fn(),
        controller: { selectedFaceIds: new Set(selected), displayedClusters: [{ faces: [1, 2] }, { faces: [3, 4, 5] }], selectAll: vi.fn(), clearSelection: vi.fn(), toggleFace: vi.fn(), toggleGroup: vi.fn(), hasMore: false, remainingCount: 0, loadMore: vi.fn(), filteredClusters: [{}, {}], focusedClusterIndex: 0 },
        ...extra,
    };
}
const props = { fetchFacesByIds: vi.fn() };

describe('JunkGroups', () => {
    it('says how many groups and faces look like non-faces, and shows the groups', () => {
        render(<JunkGroups ctrl={ctrl() as never} {...props} />);

        expect(screen.getByText(/2 groups, 5 faces/)).toBeInTheDocument();
        expect(screen.getByText('GROUP 1,2')).toBeInTheDocument();
        expect(screen.getByText('GROUP 3,4,5')).toBeInTheDocument();
    });

    it('does not offer naming for these groups', () => {
        render(<JunkGroups ctrl={ctrl() as never} {...props} />);

        expect(screen.queryByText('NAMING OFFERED')).toBeNull();
    });

    it('asks the owner to open Review Needed once when the groups are not made yet', () => {
        render(<JunkGroups ctrl={ctrl({ ready: false, groups: [], faceCount: 0 }) as never} {...props} />);

        expect(screen.getByText(/Open Review Needed once/)).toBeInTheDocument();
    });

    it('says so when no group is that much non-faces', () => {
        render(<JunkGroups ctrl={ctrl({ groups: [], faceCount: 0 }) as never} {...props} />);

        expect(screen.getByText(/No group has that many/)).toBeInTheDocument();
    });

    it('lets the owner choose how much of a group must look like non-faces', () => {
        const c = ctrl();
        render(<JunkGroups ctrl={c as never} {...props} />);

        fireEvent.change(screen.getByLabelText(/looks like non-faces/i), { target: { value: '0.5' } });

        expect(c.setMinShare).toHaveBeenCalledWith(0.5);
    });

    it('ignores a group at once, because ignoring can be undone in Set aside', () => {
        const c = ctrl();
        render(<JunkGroups ctrl={c as never} {...props} />);

        fireEvent.click(screen.getByRole('button', { name: 'ignore group 1' }));

        expect(c.ignoreFaces).toHaveBeenCalledWith([1, 2]);
    });

    it('asks before removing a group, naming the faces, and removes only on confirm', () => {
        const c = ctrl();
        render(<JunkGroups ctrl={c as never} {...props} />);

        fireEvent.click(screen.getByRole('button', { name: 'remove group 3' }));
        const dialog = screen.getByRole('dialog');
        expect(within(dialog).getByText(/Remove 3 faces\?/)).toBeInTheDocument();
        expect(c.removeFaces).not.toHaveBeenCalled();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));

        expect(c.removeFaces).toHaveBeenCalledWith([3, 4, 5]);
    });

    it('ignores or removes the selected faces from the bar, asking before it removes', () => {
        const c = ctrl({}, [1, 2, 3]);
        render(<JunkGroups ctrl={c as never} {...props} />);

        fireEvent.click(screen.getByRole('button', { name: 'Ignore' }));
        expect(c.ignoreFaces).toHaveBeenCalledWith([1, 2, 3]);

        fireEvent.click(screen.getByRole('button', { name: 'Remove: not a face' }));
        expect(within(screen.getByRole('dialog')).getByText(/Remove 3 faces\?/)).toBeInTheDocument();
        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }));
        expect(c.removeFaces).toHaveBeenCalledWith([1, 2, 3]);
    });
});
