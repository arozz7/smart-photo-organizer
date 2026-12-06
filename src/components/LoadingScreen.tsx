import { useEffect, useState } from 'react'
import { useAppVersion } from '../hooks/useAppVersion'

export default function LoadingScreen({ onReady }: { onReady: () => void }) {
    const [status, setStatus] = useState('Initializing...')
    const [progress, setProgress] = useState(0)
    const appVersion = useAppVersion()

    useEffect(() => {
        // Simulate startup sequence or listen to real events
        const steps = [
            { msg: 'Starting Background Services...', time: 500 },
            { msg: 'Connecting to Database...', time: 1000 },
            { msg: 'Loading AI Models...', time: 2000 },
            { msg: 'Preparing User Interface...', time: 800 }
        ]

        let currentStep = 0

        const nextStep = () => {
            if (currentStep >= steps.length) {
                onReady()
                return
            }

            setStatus(steps[currentStep].msg)
            setProgress(((currentStep + 1) / steps.length) * 100)

            setTimeout(() => {
                currentStep++
                nextStep()
            }, steps[currentStep].time)
        }

        nextStep()

    }, [])

    return (
        <div className="fixed inset-0 bg-surface-0 flex flex-col items-center justify-center z-50 select-none">
            <style>{`
                @keyframes logo-pulse {
                    0% { transform: scale(1); opacity: 1; }
                    50% { transform: scale(1.05); opacity: 0.8; }
                    100% { transform: scale(1); opacity: 1; }
                }
                .animate-logo-pulse {
                    animation: logo-pulse 2s infinite;
                }
            `}</style>
            <div className="w-64 space-y-4">
                <div className="flex justify-center mb-8">
                    {/* Replaced emoji with animated logo */}
                    <img src="icon.png" alt="App Logo" className="w-24 h-24 animate-logo-pulse" />
                </div>

                <h2 className="text-xl font-bold text-text-primary text-center">Smart Photo Organizer</h2>

                <div className="w-full bg-surface-1 rounded-full h-2 overflow-hidden border border-border">
                    <div
                        className="bg-accent h-full transition-all duration-300 ease-out"
                        style={{ width: `${progress}%` }}
                    />
                </div>

                <p className="text-xs text-text-tertiary text-center font-mono animate-pulse">
                    {status}
                </p>
            </div>

            <div className="absolute bottom-4 text-text-tertiary text-[10px]">
                {appVersion}
            </div>
        </div>
    )
}
