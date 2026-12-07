import { useState } from 'react'
import { Trash2Icon } from 'lucide-react'
import { FloatingActionButton } from './FloatingActionBar'
import ConfirmationModal from './ConfirmationModal'

interface RemoveFacesButtonProps {
    /** How many faces would be removed; named in the question. */
    count: number
    onRemove: () => void | Promise<void>
    disabled?: boolean
    /** Extra sentence for the question (e.g. what happens first to faces that belong to a person). */
    note?: string
}

/** "Remove: not a face" for the action bar of an Edge Cases tab. It always asks first: removing deletes the faces' data and cannot be undone. */
export default function RemoveFacesButton({ count, onRemove, disabled, note }: RemoveFacesButtonProps) {
    const [asking, setAsking] = useState(false)
    const faces = `${count.toLocaleString('en-US')} ${count === 1 ? 'face' : 'faces'}`

    return (
        <>
            <FloatingActionButton
                label="Remove: not a face"
                icon={<Trash2Icon className="w-4 h-4" />}
                onClick={() => setAsking(true)}
                disabled={disabled}
                variant="danger"
            />
            <ConfirmationModal
                open={asking}
                onOpenChange={setAsking}
                title="Remove: not a face"
                description={`Remove ${faces}? Their data is deleted for good and this cannot be undone. Use Ignore instead if you might want them back.${note ? ` ${note}` : ''}`}
                confirmLabel="Remove"
                variant="danger"
                onConfirm={async () => {
                    setAsking(false)
                    await onRemove()
                }}
            />
        </>
    )
}
