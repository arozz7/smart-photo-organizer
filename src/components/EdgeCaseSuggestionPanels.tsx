import { usePeople } from '../context/PeopleContext'
import type { EdgeCaseSuggestions } from '../hooks/useEdgeCaseSuggestions'
import Check from './Check'
import NonFaceSuggestions from './NonFaceSuggestions'
import ProfileSuggestions from './ProfileSuggestions'
import PictureSuggestions from './PictureSuggestions'
import DoubtfulFaces from './DoubtfulFaces'
import type { EdgeCaseFilterType } from './EdgeCaseFilters'

interface EdgeCaseSuggestionPanelsProps {
    active: EdgeCaseFilterType
    suggestions: EdgeCaseSuggestions
    onViewPhoto: (photoId: number) => void
}

/** The Edge Cases panel of the suggestion lists (Check, Turned faces); nothing for the other filters. */
export default function EdgeCaseSuggestionPanels({ active, suggestions, onViewPhoto }: EdgeCaseSuggestionPanelsProps) {
    const { people } = usePeople()
    if (active === 'check') {
        const { nonFace, pictures, doubtful, checkView } = suggestions
        const known = (overview: unknown, total: number) => (overview ? total : undefined)
        return (
            <Check
                view={checkView}
                onViewChange={suggestions.setCheckView}
                counts={{ unsure: known(nonFace.overview, nonFace.total), pictures: known(pictures.overview, pictures.total), doubtful: known(doubtful.overview, doubtful.total) }}
            >
                {checkView === 'unsure' && <NonFaceSuggestions ctrl={nonFace} onViewPhoto={onViewPhoto} />}
                {checkView === 'pictures' && <PictureSuggestions ctrl={pictures} onViewPhoto={onViewPhoto} />}
                {checkView === 'doubtful' && <DoubtfulFaces ctrl={doubtful} onViewPhoto={onViewPhoto} />}
            </Check>
        )
    }
    if (active !== 'profile') return null
    const personName = suggestions.focusPersonId === null ? null : people.find(person => person.id === suggestions.focusPersonId)?.name ?? `person ${suggestions.focusPersonId}`
    return <ProfileSuggestions ctrl={suggestions.profile} onViewPhoto={onViewPhoto} personName={personName} onShowEveryone={suggestions.showEveryone} />
}
