import { useAlert } from '../context/AlertContext'

/**
 * Confirmed database maintenance actions from the Settings screen:
 * normalise tags and remove duplicate faces.
 */
export function useDatabaseMaintenance() {
    const { showAlert, showConfirm } = useAlert();
    const cleanupTags = () => {
        showConfirm({
            title: 'Cleanup Tags',
            description: `This will normalize ALL existing tags:\n\n1. Convert to lowercase\n2. Split phrases into single words\n3. Remove punctuation\n4. Merge duplicates\n\nThis cannot be undone.`,
            confirmLabel: 'Run Cleanup',
            variant: 'danger',
            onConfirm: async () => {
                try {
                    // @ts-ignore
                    const res = await window.ipcRenderer.invoke('db:cleanupTags');
                    if (res.success) {
                        showAlert({
                            title: 'Cleanup Complete',
                            description: `Cleanup finished.\nTags Deleted: ${res.deletedCount}\nLinks Updated: ${res.mergedCount}`
                        });
                    } else {
                        showAlert({
                            title: 'Cleanup Failed',
                            description: res.error,
                            variant: 'danger'
                        });
                    }
                } catch (e) {
                    showAlert({
                        title: 'Error',
                        description: String(e),
                        variant: 'danger'
                    });
                }
            }
        });
    }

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

    return { cleanupTags, removeDuplicateFaces }
}
