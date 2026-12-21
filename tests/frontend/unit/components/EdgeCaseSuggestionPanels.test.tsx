/**
 * @vitest-environment happy-dom
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../../../src/context/PeopleContext', () => ({ usePeople: () => ({ people: [{ id: 7, name: 'Nadia' }], fetchFacesByIds: vi.fn() }) }));
vi.mock('../../../../src/components/NonFaceSuggestions', () => ({ default: () => <div>NON-FACE PANEL</div> }));
vi.mock('../../../../src/components/PictureSuggestions', () => ({ default: () => <div>PICTURES PANEL</div> }));
vi.mock('../../../../src/components/DoubtfulFaces', () => ({ default: () => <div>DOUBTFUL PANEL</div> }));
vi.mock('../../../../src/components/JunkGroups', () => ({ default: () => <div>GROUPS PANEL</div> }));
vi.mock('../../../../src/components/ProfileSuggestions', () => ({
    default: ({ personName }: { personName: string | null }) => <div>PROFILE PANEL {personName ?? 'everyone'}</div>,
}));

import EdgeCaseSuggestionPanels from '../../../../src/components/EdgeCaseSuggestionPanels';
import EdgeCaseFilters from '../../../../src/components/EdgeCaseFilters';

const suggestions = (focusPersonId: number | null = null, checkView = 'unsure', reviewView = 'groups') => ({ nonFace: { total: 1204, overview: {} }, profile: {}, pictures: { total: 12, overview: {} }, doubtful: { total: 3, overview: {} }, junk: { ready: true, groups: [{}, {}] }, fetchFacesByIds: vi.fn(), checkView, setCheckView: vi.fn(), reviewView, counts: { hiddenFromReview: 0 }, focusPersonId, showEveryone: vi.fn() }) as never;

describe('EdgeCaseSuggestionPanels', () => {
    it('shows the list of the open filter and nothing for the others', () => {
        const { rerender } = render(<EdgeCaseSuggestionPanels active="check" suggestions={suggestions()} onViewPhoto={vi.fn()} />);
        expect(screen.getByText('NON-FACE PANEL')).toBeInTheDocument();

        rerender(<EdgeCaseSuggestionPanels active="review" suggestions={suggestions(null, 'unsure', 'turned')} onViewPhoto={vi.fn()} />);
        expect(screen.getByText('PROFILE PANEL everyone')).toBeInTheDocument();

        rerender(<EdgeCaseSuggestionPanels active="review" suggestions={suggestions(null, 'unsure', 'single')} onViewPhoto={vi.fn()} />);
        expect(screen.queryByText(/PANEL/)).toBeNull();

        rerender(<EdgeCaseSuggestionPanels active="check" suggestions={suggestions(null, 'pictures')} onViewPhoto={vi.fn()} />);
        expect(screen.getByText('PICTURES PANEL')).toBeInTheDocument();

        rerender(<EdgeCaseSuggestionPanels active="check" suggestions={suggestions(null, 'doubtful')} onViewPhoto={vi.fn()} />);
        expect(screen.getByText('DOUBTFUL PANEL')).toBeInTheDocument();

        rerender(<EdgeCaseSuggestionPanels active="check" suggestions={suggestions(null, 'groups')} onViewPhoto={vi.fn()} />);
        expect(screen.getByText('GROUPS PANEL')).toBeInTheDocument();

        rerender(<EdgeCaseSuggestionPanels active="setaside" suggestions={suggestions()} onViewPhoto={vi.fn()} />);
        expect(screen.queryByText(/PANEL/)).toBeNull();
    });

    it('names the person the turned faces are limited to', () => {
        render(<EdgeCaseSuggestionPanels active="review" suggestions={suggestions(7, 'unsure', 'turned')} onViewPhoto={vi.fn()} />);

        expect(screen.getByText('PROFILE PANEL Nadia')).toBeInTheDocument();
    });

    it('says in Check how many faces Review leaves out while they are listed there', () => {
        const withHidden = { ...(suggestions() as object), counts: { hiddenFromReview: 1204 } } as never;
        render(<EdgeCaseSuggestionPanels active="check" suggestions={withHidden} onViewPhoto={vi.fn()} />);

        expect(screen.getByText(/1,204 faces are kept out of Review/)).toBeInTheDocument();
    });
});

describe('EdgeCaseFilters', () => {
    const counts = { review: 100, setaside: 1239, check: 1919 };

    it('has three tabs: Review, Check and Set aside, each with its count', () => {
        const onFilterChange = vi.fn();
        render(<EdgeCaseFilters activeFilter="review" onFilterChange={onFilterChange} counts={counts} />);

        expect(screen.getAllByRole('button')).toHaveLength(3);
        expect(screen.getByRole('button', { name: /^Review/ })).toHaveTextContent('100');
        expect(screen.getByRole('button', { name: /^Check/ })).toHaveTextContent('1919');
        const setAside = screen.getByRole('button', { name: /Set aside/ });
        expect(setAside).toHaveTextContent('1239');
        fireEvent.click(setAside);

        expect(onFilterChange).toHaveBeenCalledWith('setaside');
    });

    it('shows a dash on Check and Set aside until their lists are known, not a zero', () => {
        render(<EdgeCaseFilters activeFilter="review" onFilterChange={vi.fn()} counts={{ review: 1, setaside: undefined, check: undefined }} />);

        expect(screen.getByRole('button', { name: /^Check/ })).toHaveTextContent('–');
        expect(screen.getByRole('button', { name: /Set aside/ })).toHaveTextContent('–');
    });
});
