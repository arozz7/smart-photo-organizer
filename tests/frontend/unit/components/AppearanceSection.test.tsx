/**
 * @vitest-environment happy-dom
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

const setAppearance = vi.fn();
let appearance = 'graphite';
vi.mock('../../../../src/context/AppearanceContext', () => ({ useAppearance: () => ({ appearance, setAppearance }) }));

import AppearanceSection from '../../../../src/components/settings/AppearanceSection';

describe('AppearanceSection', () => {
    it('offers Graphite, Sand and the system, with the current one chosen', () => {
        appearance = 'sand';
        render(<AppearanceSection />);

        expect(screen.getByRole('radio', { name: /graphite/i })).not.toBeChecked();
        expect(screen.getByRole('radio', { name: /sand/i })).toBeChecked();
        expect(screen.getByRole('radio', { name: /follow the system/i })).not.toBeChecked();
    });

    it('saves the choice that is picked', () => {
        appearance = 'graphite';
        setAppearance.mockReset();
        render(<AppearanceSection />);

        fireEvent.click(screen.getByRole('radio', { name: /follow the system/i }));

        expect(setAppearance).toHaveBeenCalledWith('system');
    });
});
