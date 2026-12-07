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

const suggestions = (focusPersonId: number | null = null, checkView = 'unsure') => ({ nonFace: { total: 1204, overview: {} }, profile: {}, pictures: { total: 12, overview: {} }, doubtful: { total: 3, overview: {} }, junk: { ready: true, groups: [{}, {}] }, fetchFacesByIds: vi.fn(), checkView, setCheckView: vi.fn(), focusPersonId, showEveryone: vi.fn() }) as never;

describe('EdgeCaseSuggestionPanels', () => {
    it('shows the list of the open filter and nothing for the others', () => {
        const { rerender } = render(<EdgeCaseSuggestionPanels active="check" suggestions={suggestions()} onViewPhoto={vi.fn()} />);
        expect(screen.getByText('NON-FACE PANEL')).toBeInTheDocument();

        rerender(<EdgeCaseSuggestionPanels active="profile" suggestions={suggestions()} onViewPhoto={vi.fn()} />);
        expect(screen.getByText('PROFILE PANEL everyone')).toBeInTheDocument();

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
        render(<EdgeCaseSuggestionPanels active="profile" suggestions={suggestions(7)} onViewPhoto={vi.fn()} />);

        expect(screen.getByText('PROFILE PANEL Nadia')).toBeInTheDocument();
    });
});

describe('EdgeCaseFilters', () => {
    it('has a Turned faces tab with its count', () => {
        const onFilterChange = vi.fn();
        render(<EdgeCaseFilters activeFilter="unnamed" onFilterChange={onFilterChange} counts={{ unnamed: 1, setaside: 2, ungroupable: 3, background: 4, check: 5, profile: 1920 }} />);

        const tab = screen.getByRole('button', { name: /Turned faces/ });
        expect(tab).toHaveTextContent('1920');
        fireEvent.click(tab);

        expect(onFilterChange).toHaveBeenCalledWith('profile');
    });
});

describe('EdgeCaseFilters, a count that is not known yet', () => {
    it('shows a dash on the Turned faces tab until its search has run, not a zero', () => {
        render(<EdgeCaseFilters activeFilter="unnamed" onFilterChange={vi.fn()} counts={{ unnamed: 1, setaside: 2, ungroupable: 3, background: 4, check: 5, profile: undefined }} />);

        expect(screen.getByRole('button', { name: /Turned faces/ })).toHaveTextContent('–');
    });
});

describe('EdgeCaseFilters, faces hidden from Review Needed', () => {
    const counts = { unnamed: 100, setaside: 2, ungroupable: 3, background: 4, check: 5, profile: 6 };

    it('tells the user how many faces Review Needed leaves out, with a way to open them', () => {
        const onOpenCheck = vi.fn();
        render(<EdgeCaseFilters activeFilter="unnamed" onFilterChange={vi.fn()} onOpenCheck={onOpenCheck} counts={{ ...counts, hidden: 1204 }} />);

        expect(screen.getByText(/1,204 faces are not shown here/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Review them in Check/ }));

        expect(onOpenCheck).toHaveBeenCalledWith('unsure');
    });

    it('says nothing when no face is hidden, or on the other filters', () => {
        const { rerender } = render(<EdgeCaseFilters activeFilter="unnamed" onFilterChange={vi.fn()} counts={{ ...counts, hidden: 0 }} />);
        expect(screen.queryByText(/not shown here/)).toBeNull();

        rerender(<EdgeCaseFilters activeFilter="setaside" onFilterChange={vi.fn()} counts={{ ...counts, hidden: 50 }} />);
        expect(screen.queryByText(/not shown here/)).toBeNull();
    });

    it('has one Check tab in place of the Not a Face?, Pictures? and Doubtful faces tabs', () => {
        const onFilterChange = vi.fn();
        render(<EdgeCaseFilters activeFilter="unnamed" onFilterChange={onFilterChange} counts={{ ...counts, check: 1919 }} />);

        const tab = screen.getByRole('button', { name: /^Check/ });
        expect(tab).toHaveTextContent('1919');
        expect(screen.queryByRole('button', { name: /Not a Face\?/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Pictures\?/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /Doubtful faces/ })).toBeNull();
        fireEvent.click(tab);

        expect(onFilterChange).toHaveBeenCalledWith('check');
    });

    it('shows a dash on the Check tab until the lists it adds up are known', () => {
        render(<EdgeCaseFilters activeFilter="unnamed" onFilterChange={vi.fn()} counts={{ ...counts, check: undefined }} />);

        expect(screen.getByRole('button', { name: /^Check/ })).toHaveTextContent('–');
    });

    it('also tells the user how many possible pictures Review Needed leaves out, with a way to open them', () => {
        const onOpenCheck = vi.fn();
        render(<EdgeCaseFilters activeFilter="unnamed" onFilterChange={vi.fn()} onOpenCheck={onOpenCheck} counts={{ ...counts, hidden: 0, hiddenPictures: 680 }} />);

        expect(screen.getByText(/680 possible pictures are not shown here/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Review them in Check/ }));

        expect(onOpenCheck).toHaveBeenCalledWith('pictures');
    });

    it('says nothing about pictures when none is hidden', () => {
        render(<EdgeCaseFilters activeFilter="unnamed" onFilterChange={vi.fn()} counts={{ ...counts, hidden: 0, hiddenPictures: 0 }} />);

        expect(screen.queryByText(/possible pictures are not shown here/)).toBeNull();
    });
});

describe('EdgeCaseFilters, Set aside', () => {
    const counts = { unnamed: 1, setaside: 1239, ungroupable: 3, background: 4, check: 5, profile: 6 };

    it('has one Set aside tab in place of the Ignored and Removed tabs', () => {
        const onFilterChange = vi.fn();
        render(<EdgeCaseFilters activeFilter="unnamed" onFilterChange={onFilterChange} counts={counts} />);

        const tab = screen.getByRole('button', { name: /Set aside/ });
        expect(tab).toHaveTextContent('1239');
        expect(screen.queryByRole('button', { name: /^Ignored/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Removed/ })).toBeNull();
        fireEvent.click(tab);

        expect(onFilterChange).toHaveBeenCalledWith('setaside');
    });

    it('shows a dash until the count is known', () => {
        render(<EdgeCaseFilters activeFilter="unnamed" onFilterChange={vi.fn()} counts={{ ...counts, setaside: undefined }} />);

        expect(screen.getByRole('button', { name: /Set aside/ })).toHaveTextContent('–');
    });
});
