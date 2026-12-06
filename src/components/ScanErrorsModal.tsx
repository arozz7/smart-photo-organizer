import { useScan } from '../context/ScanContext'
import { exportErrorsToCsv, type ExportableError } from '../utils/exportUtils'

interface ScanErrorsModalProps {
    onClose: () => void
}

export default function ScanErrorsModal({ onClose }: ScanErrorsModalProps) {
    const { scanErrors, retryErrors, clearErrors } = useScan()

    const handleExportCsv = () => {
        const exportData: ExportableError[] = scanErrors.map((err: any) => ({
            filePath: err.file_path || '',
            errorType: err.stage || 'Unknown',
            errorMessage: err.error_message || '',
            scanType: err.stage || 'Unknown',
            timestamp: err.timestamp ? new Date(err.timestamp).toLocaleString() : ''
        }))

        const today = new Date().toISOString().split('T')[0]
        exportErrorsToCsv(exportData, `scan-errors-${today}`)
    }

    return (
        <div className="fixed inset-0 bg-scrim backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-surface-1 rounded-lg shadow-xl w-full max-w-2xl max-h-[80vh] flex flex-col border border-border">
                <div className="p-4 border-b border-border flex justify-between items-center">
                    <h3 className="text-lg font-semibold text-danger flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                        Scan Errors ({scanErrors.length})
                    </h3>
                    <button onClick={onClose} className="text-text-secondary hover:text-text-primary">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                    {scanErrors.length === 0 ? (
                        <div className="text-center text-text-tertiary py-8">No errors found.</div>
                    ) : (
                        scanErrors.map((err: any) => (
                            <div key={err.id} className="bg-surface-0/50 p-3 rounded border border-border/50 flex flex-col gap-1">
                                <div className="flex justify-between items-start gap-4">
                                    <div className="text-sm font-medium text-text-primary break-all">{err.file_path}</div>
                                    <span className="text-xs bg-surface-2 text-text-secondary px-2 py-0.5 rounded shrink-0">{err.stage}</span>
                                </div>
                                <div className="text-xs text-danger font-mono bg-surface-0 p-1 rounded overflow-x-auto">
                                    {err.error_message}
                                </div>
                                <div className="text-xs text-text-tertiary text-right">
                                    {new Date(err.timestamp).toLocaleString()}
                                </div>
                            </div>
                        ))
                    )}
                </div>

                <div className="p-4 border-t border-border flex justify-end gap-3 bg-surface-1 rounded-b-lg">
                    <button
                        onClick={clearErrors}
                        className="px-4 py-2 bg-surface-2 hover:bg-surface-3 text-text-primary rounded text-sm transition-colors"
                    >
                        Clear List
                    </button>
                    <button
                        onClick={handleExportCsv}
                        disabled={scanErrors.length === 0}
                        className="px-4 py-2 bg-info hover:bg-info/90 disabled:bg-surface-2 disabled:text-text-tertiary disabled:cursor-not-allowed text-surface-0 rounded text-sm transition-colors font-medium flex items-center gap-2"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        Export CSV
                    </button>
                    <button
                        onClick={() => {
                            retryErrors()
                            onClose()
                        }}
                        className="px-4 py-2 bg-danger hover:bg-danger/90 text-surface-0 rounded text-sm transition-colors font-medium flex items-center gap-2"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                        Retry All
                    </button>
                </div>
            </div>
        </div>
    )
}

