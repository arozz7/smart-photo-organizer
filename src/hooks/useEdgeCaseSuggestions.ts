import { useCallback, useEffect, useRef, useState } from 'react'
import type { EdgeCaseFilterType } from '../components/EdgeCaseFilters'
import { useNonFaceSuggestions } from './useNonFaceSuggestions'
import { useProfileSuggestions } from './useProfileSuggestions'
import { usePictureSuggestions } from './usePictureSuggestions'
import { useDoubtfulFaces } from './useDoubtfulFaces'
import { useRemovedFaces } from './useRemovedFaces'
import { useJunkGroups } from './useJunkGroups'
import type { SetAsideView } from '../components/SetAside'
import type { CheckView } from '../components/Check'
import type { ReviewView } from '../components/Review'
import { clearEdgeCaseIntent, pendingEdgeCaseIntent } from '../utils/edgeCaseIntent'

/** The tab People opens on when another page asked for an Edge Cases filter (see edgeCaseIntent), else undefined. */
export const pendingEdgeCaseTab = () => pendingEdgeCaseIntent()?.tab

/**
 * The Edge Cases filter that is open and the three suggestion lists (Not a face, Turned faces, Pictures), so the People page holds one hook
 * instead of one per list. A list loads only while its filter is open. `focusPersonId` limits Turned faces to one person
 * (from the button on that person's page).
 *
 * What Review Needed shows depends on those lists (faces hidden in Not a face? and Pictures?, faces assigned in Turned faces). When a list changes
 * something, Review Needed is marked out of date and `reloadReview` runs when the user goes back to it, not before (grouping the faces takes a while).
 */
export function useEdgeCaseSuggestions(reloadReview?: () => void) {
    const [activeFilter, setFilter] = useState<EdgeCaseFilterType>(() => pendingEdgeCaseIntent()?.filter ?? 'review')
    const [focusPersonId, setFocusPersonId] = useState<number | null>(() => pendingEdgeCaseIntent()?.personId ?? null)
    useEffect(() => clearEdgeCaseIntent(), [])

    const reviewOutOfDate = useRef(false)
    const markReviewOutOfDate = useCallback(() => { reviewOutOfDate.current = true }, [])
    const [reviewView, setView] = useState<ReviewView>(() => pendingEdgeCaseIntent()?.reviewView ?? 'groups')
    // The groups are what goes out of date; they are made again when the user comes back to them.
    const showGroups = useCallback(() => {
        if (!reviewOutOfDate.current) return
        reviewOutOfDate.current = false
        reloadReview?.()
    }, [reloadReview])
    const setActiveFilter = useCallback((filter: EdgeCaseFilterType) => {
        setFilter(filter)
        if (filter === 'review' && reviewView === 'groups') showGroups()
    }, [reviewView, showGroups])
    const setReviewView = useCallback((view: ReviewView) => {
        setView(view)
        if (view === 'groups') showGroups()
    }, [showGroups])

    const [setAsideView, setSetAsideView] = useState<SetAsideView>('ignored')
    const [checkView, setCheckView] = useState<CheckView>('unsure')

    const nonFace = useNonFaceSuggestions({ enabled: activeFilter === 'check' && checkView === 'unsure', onReviewChanged: markReviewOutOfDate })
    const profile = useProfileSuggestions({ enabled: activeFilter === 'review' && reviewView === 'turned', personId: focusPersonId, onReviewChanged: markReviewOutOfDate })

    const pictures = usePictureSuggestions({ enabled: activeFilter === 'check' && checkView === 'pictures', onReviewChanged: markReviewOutOfDate })
    const doubtful = useDoubtfulFaces({ enabled: activeFilter === 'check' && checkView === 'doubtful', onReviewChanged: markReviewOutOfDate })
    const junk = useJunkGroups({ enabled: activeFilter === 'check' && checkView === 'groups', onReviewChanged: markReviewOutOfDate })
    const removed = useRemovedFaces({ enabled: activeFilter === 'setaside', onReviewChanged: markReviewOutOfDate })

    const counts = {
        // The count of Check is the three overviews added up; until all are ready it is unknown, not zero.
        check: nonFace.overview && pictures.overview && doubtful.overview ? nonFace.total + pictures.total + doubtful.total : undefined,
        // The turned-face search starts when its tab is opened; until it is ready the count is unknown, not zero.
        profile: profile.overview?.state === 'ready' ? profile.total : undefined,
        // Faces Review leaves out because Check holds them.
        hiddenFromReview: (nonFace.overview?.hiddenFromReview ?? 0) + (pictures.overview?.hiddenFromReview ?? 0),
    }

    return { activeFilter, setActiveFilter, reviewView, setReviewView, markReviewOutOfDate, setAsideView, setSetAsideView, checkView, setCheckView, junk, nonFace, profile, pictures, doubtful, removed, counts, focusPersonId, showEveryone: () => setFocusPersonId(null) }
}

export type EdgeCaseSuggestions = ReturnType<typeof useEdgeCaseSuggestions>
