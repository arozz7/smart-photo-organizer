import React, { useState, useMemo, useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { VirtuosoGrid } from 'react-virtuoso'
import { useFlexZoom } from '../hooks/useFlexZoom'
import { useSearch } from '../hooks/useSearch'
import FilterPanel from '../components/FilterPanel'
import FilterBuilder from '../components/FilterBuilder'
import PhotoDetail from '../components/PhotoDetail'
import type { PhotoFilter, SearchSort } from '../types/filterTypes'

const PROBLEM_TEXT = {
    'no-model': { title: 'The search model is not downloaded', text: 'Download the SigLIP2 Search Model under Settings, AI Models.' },
    failed: { title: 'The description search failed', text: 'Try again. The log says what went wrong.' },
    error: { title: 'The search failed', text: 'Try again. The log says what went wrong.' },
}

export default function Search() {
    const [searchParams, setSearchParams] = useSearchParams()
    const {
        photos,
        total,
        loading,
        hasMore,
        hasActiveFilter,
        filter,
        compoundFilter,
        sort,
        metadata,
        smartAlbums,
        setFilter,
        setCompoundFilter,
        setSort,
        problem,
        unindexed,
        searchByDescription,
        loadMore,
        clearFilters,
        createSmartAlbum,
        deleteSmartAlbum,
        applySmartAlbum,
    } = useSearch()

    const { containerRef, itemStyle } = useFlexZoom({ storageKey: 'search', default: 150 })
    const [showCompound, setShowCompound] = useState(false)
    const [viewingPhoto, setViewingPhoto] = useState<any>(null)
    const urlParamsApplied = useRef(false)

    // Apply URL query params as initial filter (e.g. from Timeline widget)
    useEffect(() => {
        if (urlParamsApplied.current) return
        const year = searchParams.get('year')
        const month = searchParams.get('month')
        if (year || month) {
            const initialFilter: PhotoFilter = {}
            if (year) initialFilter.year = parseInt(year)
            if (month) initialFilter.month = parseInt(month)
            setFilter(initialFilter)
            // Clean URL params after applying
            setSearchParams({}, { replace: true })
            urlParamsApplied.current = true
        }
    }, [searchParams, setFilter, setSearchParams])

    const navigatePhoto = (dir: number) => {
        if (!viewingPhoto) return
        const idx = photos.findIndex((p: any) => p.id === viewingPhoto.id)
        const next = photos[idx + dir]
        if (next) setViewingPhoto(next)
    }

    // Active filter chips
    const activeChips = useMemo(() => {
        const chips: { key: string; label: string }[] = []
        if (compoundFilter) {
            chips.push({ key: 'compound', label: `Compound (${compoundFilter.groups.length} groups)` })
            return chips
        }
        if (filter.description) chips.push({ key: 'description', label: `Looks like: ${filter.description}` })
        if (filter.search) chips.push({ key: 'search', label: `"${filter.search}"` })
        if (filter.folder) chips.push({ key: 'folder', label: `Folder: ${filter.folder.split('\\').pop() || filter.folder}` })
        if (filter.tag) chips.push({ key: 'tag', label: `Tag: ${filter.tag}` })
        if (filter.people?.length) chips.push({ key: 'people', label: filter.people.map(id => metadata.people.find(p => p.id === id)?.name ?? 'Person').join(' and ') })
        if (filter.year) chips.push({ key: 'year', label: `Year: ${filter.year}` })
        if (filter.month) chips.push({ key: 'month', label: `Month: ${filter.month}` })
        if (filter.camera) chips.push({ key: 'camera', label: `Camera: ${filter.camera}` })
        if (filter.fileType) chips.push({ key: 'fileType', label: `Type: ${filter.fileType.toUpperCase()}` })
        if (filter.blurScoreMin !== undefined) chips.push({ key: 'blurMin', label: `Blur >= ${filter.blurScoreMin}` })
        if (filter.blurScoreMax !== undefined) chips.push({ key: 'blurMax', label: `Blur <= ${filter.blurScoreMax}` })
        if (filter.hasFaces !== undefined) chips.push({ key: 'faces', label: filter.hasFaces ? 'Has faces' : 'No faces' })
        if (filter.frontalFacesOnly) chips.push({ key: 'frontal', label: 'Frontal faces' })
        if (filter.unnamedFacesOnly) chips.push({ key: 'unnamed', label: 'Unnamed faces' })
        if (filter.confidenceTier) chips.push({ key: 'confidence', label: `Confidence: ${filter.confidenceTier}` })
        if (filter.dateFrom) chips.push({ key: 'dateFrom', label: `From: ${filter.dateFrom}` })
        if (filter.dateTo) chips.push({ key: 'dateTo', label: `To: ${filter.dateTo}` })
        return chips
    }, [filter, compoundFilter, metadata.people])

    const removeChip = (key: string) => {
        if (key === 'compound') {
            setCompoundFilter(null)
            return
        }
        const updated: PhotoFilter = { ...filter }
        const fieldMap: Record<string, keyof PhotoFilter> = {
            description: 'description', search: 'search', folder: 'folder', tag: 'tag', people: 'people',
            year: 'year', month: 'month', camera: 'camera', fileType: 'fileType',
            blurMin: 'blurScoreMin', blurMax: 'blurScoreMax', faces: 'hasFaces',
            frontal: 'frontalFacesOnly', unnamed: 'unnamedFacesOnly',
            confidence: 'confidenceTier', dateFrom: 'dateFrom', dateTo: 'dateTo',
        }
        const field = fieldMap[key]
        if (field) delete updated[field]
        setFilter(updated)
    }

    const GridList = useMemo(() => React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
        ({ style, children, ...props }, ref) => (
            <div ref={ref} {...props} style={{ ...style, display: 'flex', flexWrap: 'wrap', gap: '12px', paddingLeft: '12px', paddingRight: '12px', paddingTop: '12px' }}>
                {children}
            </div>
        )
    ), [])

    const GridItem = useMemo(() => React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
        ({ children, ...props }, ref) => (
            <div ref={ref} {...props} style={{ ...itemStyle, flex: '0 0 auto' }}>
                {children}
            </div>
        )
    ), [itemStyle])

    return (
        <div className="flex h-full bg-surface-0">
            {/* Filter sidebar */}
            <FilterPanel
                filter={filter}
                metadata={metadata}
                smartAlbums={smartAlbums}
                onFilterChange={setFilter}
                onClear={clearFilters}
                onSaveAlbum={createSmartAlbum}
                onLoadAlbum={applySmartAlbum}
                onDeleteAlbum={deleteSmartAlbum}
                onOpenCompound={() => setShowCompound(true)}
                onDescriptionSearch={searchByDescription}
            />

            {/* Main area */}
            <div className="flex-1 flex flex-col overflow-hidden">
                {/* Top bar */}
                <header className="h-12 border-b border-border flex items-center px-4 bg-surface-1/50 backdrop-blur shrink-0 gap-3">
                    <span className="text-sm text-text-secondary">
                        {/* A description ranks every photo the filters allow, so their number says nothing. */}
                        {filter.description && total > 0 ? 'Best matches first' : total > 0 ? `${total.toLocaleString()} results` : 'No results'}
                    </span>

                    {/* Active chips */}
                    <div className="flex-1 flex items-center gap-1.5 overflow-x-auto">
                        {activeChips.map(chip => (
                            <span
                                key={chip.key}
                                className="inline-flex items-center gap-1 bg-accent-subtle text-accent text-xs px-2 py-0.5 rounded-full whitespace-nowrap"
                            >
                                {chip.label}
                                <button
                                    onClick={() => removeChip(chip.key)}
                                    className="hover:text-text-primary ml-0.5"
                                >
                                    x
                                </button>
                            </span>
                        ))}
                        {activeChips.length > 0 && (
                            <button
                                onClick={clearFilters}
                                className="text-xs text-text-secondary hover:text-text-primary whitespace-nowrap"
                            >
                                Clear all
                            </button>
                        )}
                    </div>

                    {/* Sort */}
                    <select
                        aria-label="Sort"
                        value={filter.description ? 'best' : sort}
                        disabled={!!filter.description}
                        onChange={e => setSort(e.target.value as SearchSort)}
                        className="bg-surface-2 text-text-primary text-xs rounded px-2 py-1 border border-border-strong focus:border-accent focus:outline-none"
                    >
                        {filter.description && <option value="best">Best match</option>}
                        <option value="date_desc">Newest</option>
                        <option value="date_asc">Oldest</option>
                        <option value="name_asc">Name A-Z</option>
                        <option value="name_desc">Name Z-A</option>
                    </select>
                </header>

                {(unindexed > 0 && !problem) && (
                    <p className="px-4 py-1 text-xs text-text-secondary border-b border-border">
                        {unindexed.toLocaleString()} photos are not indexed yet and are not among these results.
                    </p>
                )}

                {/* Photo grid */}
                <div ref={containerRef} className="flex-1 overflow-hidden">
                    {!hasActiveFilter && photos.length === 0 ? (
                        <div className="flex items-center justify-center h-full text-text-tertiary">
                            <div className="text-center max-w-sm">
                                <p className="text-lg mb-2">Search &amp; Filter</p>
                                <p className="text-sm mb-4">Use the filters on the left to find photos. Try a blur preset, pick a year, or search by file name.</p>
                                {smartAlbums.length > 0 && (
                                    <p className="text-xs text-text-tertiary">Or load a saved Smart Album from the sidebar.</p>
                                )}
                            </div>
                        </div>
                    ) : photos.length === 0 && !loading ? (
                        <div className="flex items-center justify-center h-full text-text-tertiary">
                            <div className="text-center">
                                <p className="text-lg mb-2">{problem ? PROBLEM_TEXT[problem].title : 'No photos found'}</p>
                                <p className="text-sm">{problem ? PROBLEM_TEXT[problem].text : 'Adjust your filters or try a different search'}</p>
                            </div>
                        </div>
                    ) : (
                        <VirtuosoGrid
                            totalCount={photos.length}
                            components={{
                                List: GridList,
                                Item: GridItem,
                            }}
                            endReached={() => {
                                if (hasMore && !loading) loadMore()
                            }}
                            itemContent={(index: number) => {
                                const photo = photos[index]
                                if (!photo) return null
                                const src = photo.preview_cache_path
                                    ? `local-resource://${encodeURIComponent(photo.preview_cache_path)}`
                                    : `local-resource://${encodeURIComponent(photo.file_path)}`
                                return (
                                    <div
                                        className="relative w-full h-full rounded-lg overflow-hidden cursor-pointer group bg-surface-1"
                                        onClick={() => setViewingPhoto(photo)}
                                    >
                                        <img
                                            src={src}
                                            alt=""
                                            loading="lazy"
                                            className="w-full h-full object-cover transition-transform group-hover:scale-105"
                                        />
                                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
                                    </div>
                                )
                            }}
                        />
                    )}
                    {loading && (
                        <div className="flex justify-center py-4">
                            <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                        </div>
                    )}
                </div>
            </div>

            {/* Compound filter builder modal */}
            {showCompound && (
                <FilterBuilder
                    initial={compoundFilter}
                    metadata={metadata}
                    onApply={(cf) => {
                        setCompoundFilter(cf)
                        setShowCompound(false)
                    }}
                    onClose={() => setShowCompound(false)}
                />
            )}

            {/* Photo detail overlay */}
            {viewingPhoto && (
                <PhotoDetail
                    photo={viewingPhoto}
                    onClose={() => setViewingPhoto(null)}
                    onNext={() => navigatePhoto(1)}
                    onPrev={() => navigatePhoto(-1)}
                />
            )}
        </div>
    )
}
