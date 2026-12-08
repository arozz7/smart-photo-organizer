/**
 * @vitest-environment happy-dom
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../../../src/components/FaceThumbnail', () => ({ default: () => null }));
vi.mock('../../../../src/components/ClusterList', () => ({ default: () => <div>GROUPS</div> }));

import SetAside from '../../../../src/components/SetAside';
import IgnoredFaces from '../../../../src/components/IgnoredFaces';

describe('SetAside', () => {
    it('lets the user choose between the faces they ignored and the faces they removed, with the counts', () => {
        render(<SetAside view="ignored" onViewChange={vi.fn()} ignoredCount={1234} removedCount={5}><div>PANEL</div></SetAside>);

        expect(screen.getByRole('button', { name: /Ignored/ })).toHaveTextContent('1,234');
        expect(screen.getByRole('button', { name: /Removed/ })).toHaveTextContent('5');
        expect(screen.getByRole('button', { name: /Ignored/ })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('button', { name: /Removed/ })).toHaveAttribute('aria-pressed', 'false');
    });

    it('shows a dash, not a zero, for a count that is not known yet', () => {
        render(<SetAside view="ignored" onViewChange={vi.fn()} ignoredCount={2} removedCount={undefined}><div>PANEL</div></SetAside>);

        expect(screen.getByRole('button', { name: /Removed/ })).toHaveTextContent('–');
    });

    it('switches the view when the other choice is pressed, and does nothing for the open one', () => {
        const onViewChange = vi.fn();
        render(<SetAside view="ignored" onViewChange={onViewChange} ignoredCount={2} removedCount={5}><div>PANEL</div></SetAside>);

        fireEvent.click(screen.getByRole('button', { name: /Ignored/ }));
        expect(onViewChange).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: /Removed/ }));

        expect(onViewChange).toHaveBeenCalledWith('removed');
    });

    it('shows the list it is given', () => {
        render(<SetAside view="removed" onViewChange={vi.fn()} ignoredCount={0} removedCount={0}><div>THE LIST</div></SetAside>);

        expect(screen.getByText('THE LIST')).toBeInTheDocument();
    });
});

describe('IgnoredFaces', () => {
    const face = (id: number) => ({ id, photo_id: id + 100, file_path: `p${id}.jpg`, box: { x: 0, y: 0, width: 1, height: 1 }, width: 100 });
    const ctrl = (selected: number[], extra: Record<string, unknown> = {}) => ({
        faces: [face(1), face(2)], source: 'all', setSource: vi.fn(), counts: { total: 9, user: 5, background: 4 }, loading: false, totalCount: 2, isGrouping: false, clustering: false,
        handleRestore: vi.fn(), handleClusterToggle: vi.fn(), handleLoadMore: vi.fn(),
        controller: { selectedFaceIds: new Set(selected), selectAll: vi.fn(), clearSelection: vi.fn(), toggleFace: vi.fn(), toggleGroup: vi.fn(), displayedClusters: [], hasMore: false, remainingCount: 0, loadMore: vi.fn(), filteredClusters: [], focusedClusterIndex: 0 },
        ...extra,
    }) as never;
    const props = { containerRef: { current: null }, gridStyle: {}, fetchFacesByIds: vi.fn(), onViewPhoto: vi.fn() };

    it('restores the selected faces', () => {
        const c = ctrl([1, 2]);
        render(<IgnoredFaces ctrl={c} {...props} />);

        fireEvent.click(screen.getByRole('button', { name: 'Restore Selected' }));

        expect((c as { handleRestore: ReturnType<typeof vi.fn> }).handleRestore).toHaveBeenCalledWith([1, 2]);
    });

    it('offers no restore while nothing is selected', () => {
        render(<IgnoredFaces ctrl={ctrl([])} {...props} />);

        expect(screen.queryByRole('button', { name: 'Restore Selected' })).toBeNull();
    });

    it('says how many more faces can be loaded', () => {
        render(<IgnoredFaces ctrl={ctrl([], { totalCount: 500 })} {...props} />);

        expect(screen.getByRole('button', { name: /Load More \(498 remaining\)/ })).toBeInTheDocument();
    });

    it('opens the photo of a face', () => {
        render(<IgnoredFaces ctrl={ctrl([])} {...props} />);

        fireEvent.click(screen.getAllByTitle('View Original Photo')[0]);

        expect(props.onViewPhoto).toHaveBeenCalledWith(101);
    });

    it('offers a choice of who ignored the faces, with the counts, and says which is open', () => {
        const c = ctrl([]);
        render(<IgnoredFaces ctrl={c} {...props} />);

        expect(screen.getByRole('button', { name: /All \(9\)/ })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('button', { name: /Ignored by you \(5\)/ })).toHaveAttribute('aria-pressed', 'false');
        fireEvent.click(screen.getByRole('button', { name: /Ignored by the background check \(4\)/ }));

        expect((c as { setSource: ReturnType<typeof vi.fn> }).setSource).toHaveBeenCalledWith('background_verification');
    });
});
