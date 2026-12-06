import { useEffect, useState } from 'react'
import { GearIcon } from '@radix-ui/react-icons'
import { useDashboard } from '../context/DashboardContext'
import WidgetGrid from '../components/dashboard/WidgetGrid'
import WidgetCustomizationModal from '../components/dashboard/WidgetCustomizationModal'
import type { DashboardLayoutConfig } from '../context/DashboardContext'

export default function Home() {
    const { loading, loaded, refresh, updateLayoutConfig } = useDashboard();
    const [customizeOpen, setCustomizeOpen] = useState(false);

    // Fetch dashboard data on mount (lazy load)
    useEffect(() => {
        if (!loaded) {
            refresh();
        }
    }, [loaded, refresh]);

    const today = new Date();
    const dateString = today.toLocaleDateString('default', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    });

    const handleLayoutSave = (config: DashboardLayoutConfig) => {
        updateLayoutConfig(config);
    };

    return (
        <div className="flex flex-col h-full bg-surface-0">
            {/* Header */}
            <header className="h-14 border-b border-border flex items-center px-6 bg-surface-1/50 backdrop-blur shrink-0">
                <div>
                    <h2 className="text-lg font-semibold text-text-primary">Home</h2>
                </div>
                <span className="ml-3 text-sm text-text-secondary">{dateString}</span>
                <div className="ml-auto flex items-center gap-2">
                    <button
                        onClick={() => setCustomizeOpen(true)}
                        className="p-2 rounded-md text-text-secondary hover:text-text-primary hover:bg-surface-3 transition-colors"
                        title="Customize dashboard"
                    >
                        <GearIcon className="w-4 h-4" />
                    </button>
                    <button
                        onClick={refresh}
                        disabled={loading}
                        className="text-sm text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
                    >
                        {loading ? 'Refreshing...' : 'Refresh'}
                    </button>
                </div>
            </header>

            {/* Content */}
            <div className="flex-1 overflow-auto p-6">
                {loading && !loaded ? (
                    <div className="flex items-center justify-center h-full">
                        <div className="text-text-tertiary text-sm">Loading dashboard...</div>
                    </div>
                ) : (
                    <WidgetGrid />
                )}
            </div>

            <WidgetCustomizationModal
                open={customizeOpen}
                onOpenChange={setCustomizeOpen}
                onSave={handleLayoutSave}
            />
        </div>
    );
}
