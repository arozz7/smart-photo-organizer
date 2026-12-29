import { useAlert } from '../context/AlertContext'

/**
 * Confirmed database maintenance actions from the Settings screen:
 * remove duplicate faces.
 */
export function useDatabaseMaintenance() {
    const { showAlert, showConfirm } = useAlert();
    const removeDuplicateFaces = () => {
        showConfirm({
            title: 'Deduplicate Faces',
            description: 'Find and remove duplicate faces? This will keep named faces and remove duplicates.',
            confirmLabel: 'Start Cleanup',
            onConfirm: async () => {
                try {
                    // @ts-ignore
                    const res = await window.ipcRenderer.invoke('db:removeDuplicateFaces')
                    showAlert({
                        title: 'Cleanup Complete',
                        description: `Removed ${res.removedCount} duplicate faces.`
                    });
                } catch (e) {
                    showAlert({
                        title: 'Cleanup Failed',
                        description: String(e),
                        variant: 'danger'
                    });
                }
            }
        });
    }

    return { removeDuplicateFaces }
}
