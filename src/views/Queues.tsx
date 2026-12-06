import { useAI } from '../context/AIContext'
import { useScanStatistics } from '../hooks/useScanStatistics'
import { useUnscannedScan } from '../hooks/useUnscannedScan'
import { secondsPerPhoto } from '../utils/queueEstimate'
import { UnscannedPhotosCard } from '../components/UnscannedPhotosCard'
import { AnimatedNumber } from '../components/queues/AnimatedNumber'
import { QueueStatusBar } from '../components/queues/QueueStatusBar'
import { QueueProgress } from '../components/queues/QueueProgress'
import { GpuProtectionSettings } from '../components/queues/GpuProtectionSettings'
import { NextUpList } from '../components/queues/NextUpList'
import { UsageTips } from '../components/queues/UsageTips'
import { PerformanceCard } from '../components/queues/PerformanceCard'
import { ActivityCard } from '../components/queues/ActivityCard'
import { SystemStatusCard } from '../components/queues/SystemStatusCard'
import { BackgroundWorkCard } from '../components/queues/BackgroundWorkCard'

export default function Queues() {
    const { processingQueue } = useAI()
    const { history, stats, reload } = useScanStatistics()
    const unscanned = useUnscannedScan()

    return (
        <div className="p-8 h-full overflow-y-auto bg-surface-0 text-text-primary">
            <h2 className="text-3xl font-bold mb-8 text-text-primary">Queue Management</h2>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

                {/* AI Queue Control Panel */}
                <div className="self-start bg-surface-1 rounded-lg border border-border p-6 space-y-6">
                    <div className="flex justify-between items-start">
                        <h3 className="text-xl font-semibold text-accent">AI Processing Queue</h3>
                        <div className="px-3 py-1 rounded-full text-xs font-bold bg-surface-0 border border-border">
                            <AnimatedNumber value={processingQueue.length} suffix=" Pending" />
                        </div>
                    </div>

                    <QueueStatusBar />
                    <QueueProgress
                        adding={unscanned.status?.enabled ?? false}
                        waiting={unscanned.status?.waiting ?? 0}
                        perPhoto={secondsPerPhoto(history)}
                    />
                    <GpuProtectionSettings />
                    <NextUpList />
                </div>

                {/* Library, speed and system */}
                <div className="space-y-6">
                    <UnscannedPhotosCard scan={unscanned} />
                    <BackgroundWorkCard />
                    <PerformanceCard history={history} stats={stats} />
                    <ActivityCard history={history} stats={stats} reload={() => void reload()} />
                    <SystemStatusCard />
                    <UsageTips />
                </div>

            </div>

        </div>
    )
}
