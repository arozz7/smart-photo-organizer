import { useState } from 'react'
import { useAI } from '../../context/AIContext'
import { usePeople } from '../../context/PeopleContext'
import { useAlert } from '../../context/AlertContext'
import type { SystemStatus } from '../../types/systemStatus'
import { StatusRow, StatusSection } from './StatusRow'

/** The face search index, with the button that rebuilds it from the database. */
export function SearchIndexStatus({ status }: { status: SystemStatus }) {
    const { fetchSystemStatus } = useAI()
    const { rebuildIndex } = usePeople()
    const { showAlert } = useAlert()
    const [syncing, setSyncing] = useState(false)
    const { faiss } = status

    const sync = async () => {
        setSyncing(true)
        try {
            const res = await rebuildIndex()
            if (res.success) {
                showAlert({ title: 'Index Synced', description: `Successfully indexed ${res.count} face vectors.` })
                await fetchSystemStatus()
            } else {
                showAlert({ title: 'Sync Failed', description: res.error || 'Unknown error', variant: 'danger' })
            }
        } finally {
            setSyncing(false)
        }
    }

    return (
        <StatusSection title="Face search index (FAISS)">
            <StatusRow label="Index" tone={faiss.loaded ? 'good' : 'bad'}>{faiss.loaded ? 'Ready' : 'Not loaded'}</StatusRow>
            <StatusRow label="Faces indexed">{(faiss.count ?? 0).toLocaleString('en-US')}</StatusRow>
            <StatusRow label="Dimensions">{faiss.dim ?? 0}</StatusRow>
            <button
                disabled={syncing}
                onClick={() => void sync()}
                className="w-full mt-2 py-1.5 bg-surface-2 hover:bg-surface-3 disabled:opacity-50 disabled:cursor-default text-text-primary rounded text-xs transition-colors"
            >
                {syncing ? 'Syncing...' : 'Sync FAISS with Database'}
            </button>
        </StatusSection>
    )
}
