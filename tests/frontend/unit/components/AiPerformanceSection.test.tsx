/**
 * @vitest-environment happy-dom
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../../../src/components/SettingsModal', () => ({ default: () => null }));

import AiPerformanceSection from '../../../../src/components/settings/AiPerformanceSection';

const baseProps = {
    aiProfile: 'high' as const,
    backgroundDuringScan: false,
    onProfileChange: vi.fn(),
    onBackgroundDuringScanChange: vi.fn(),
};

describe('AiPerformanceSection: background tasks while scanning', () => {
    it('is off by default, so scans keep the engine to themselves', () => {
        render(<AiPerformanceSection {...baseProps} />);

        expect((screen.getByLabelText('Run background tasks while scanning') as HTMLInputElement).checked).toBe(false);
    });

    it('shows the saved choice', () => {
        render(<AiPerformanceSection {...baseProps} backgroundDuringScan={true} />);

        expect((screen.getByLabelText('Run background tasks while scanning') as HTMLInputElement).checked).toBe(true);
    });

    it('reports the new choice', () => {
        const onBackgroundDuringScanChange = vi.fn();
        render(<AiPerformanceSection {...baseProps} onBackgroundDuringScanChange={onBackgroundDuringScanChange} />);

        fireEvent.click(screen.getByLabelText('Run background tasks while scanning'));

        expect(onBackgroundDuringScanChange).toHaveBeenCalledWith(true);
    });

});

