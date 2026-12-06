import React, { useState, useMemo, useEffect } from 'react'
import { useScan } from '../context/ScanContext'
import { useAI } from '../context/AIContext'
import { useAlert } from '../context/AlertContext'
import { VirtuosoGrid } from 'react-virtuoso'
import { useFlexZoom } from '../hooks/useFlexZoom'

import ScanErrorsModal from '../components/ScanErrorsModal'
import SettingsModal from '../components/SettingsModal'
import SendToButton from '../components/SendToButton'
import { GearIcon, ChevronDownIcon, Cross2Icon, ImageIcon, MagnifyingGlassIcon, MixerHorizontalIcon } from '@radix-ui/react-icons'
import { EmptyState } from '../components/ui/EmptyState'

function FilterPill({ value, onRemove }: { value: string; onRemove: () => void }) {
    return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-accent-subtle text-accent rounded-full text-xs font-medium border border-accent/30">
            {value}
            <button
                onClick={onRemove}
                className="ml-0.5 text-accent hover:text-text-primary transition-colors"
                aria-label={`Remove ${value} filter`}
            >
                <Cross2Icon className="w-3 h-3" />
            </button>
        </span>
    )
}

export default function Library() {
    const { scanning, startScan, scanPath, photos, loadMorePhotos, hasMore, filter, setFilter, availableTags, availableFolders, availablePeople, scanErrors, loadScanErrors, setViewingPhoto, rescanFiles } = useScan()
    const { setThrottled } = useAI()
    const { showAlert, showConfirm } = useAlert()
    const { containerRef, itemStyle } = useFlexZoom({ storageKey: 'library', default: 150 })
    const [localPath, setLocalPath] = useState(scanPath || 'D:\\Photos')
    const [isSelectionMode, setIsSelectionMode] = useState(false)
    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
    const [showErrors, setShowErrors] = useState(false)
    const [showSettings, setShowSettings] = useState(false)
    const [showScanMenu, setShowScanMenu] = useState(false)

    useEffect(() => {
        loadScanErrors()
        // Enable Throttling to keep scrolling smooth
        setThrottled(true)
        return () => setThrottled(false)
    }, [])

    useEffect(() => {
        if (photos.length === 0 && hasMore && !scanning) {
            loadMorePhotos()
        }
    }, [scanning])

    const handleScan = async (forceRescan = false) => {
        try {
            setShowScanMenu(false)
            await startScan(localPath, { forceRescan })
        } catch (err) {
            console.error('Scan failed', err)
        }
    }

    const handleBrowse = async () => {
        // @ts-ignore
        const dir = await window.ipcRenderer.invoke('dialog:openDirectory')
        if (dir) {
            setLocalPath(dir)
        }
    }

    const toggleSelection = (id: number) => {
        const newSelected = new Set(selectedIds)
        if (newSelected.has(id)) {
            newSelected.delete(id)
        } else {
            newSelected.add(id)
        }
        setSelectedIds(newSelected)
    }

    const handleRescanSelected = () => {
        if (selectedIds.size === 0) return

        showConfirm({
            title: 'Rescan Selected',
            description: `Force rescan (refresh metadata + AI) for ${selectedIds.size} selected photos?`,
            confirmLabel: 'Rescan Now',
            onConfirm: async () => {
                console.log(`[UI] User confirmed Rescan Selected IDs: ${selectedIds.size}, Force: TRUE`);
                await rescanFiles(Array.from(selectedIds), true) // Always force rescan for manual selection? Or allow choice? UI implies force "Rescan Now"
                setIsSelectionMode(false)
                setSelectedIds(new Set())
            }
        });
    }

    const [showFilterScanMenu, setShowFilterScanMenu] = useState(false)

    // ... (existing code)

    const handleRescanFiltered = async (forceRescan = false) => {
        setShowFilterScanMenu(false)
        showConfirm({
            title: forceRescan ? 'Bulk Force Rescan' : 'Bulk Rescan',
            description: forceRescan
                ? 'FORCE rescan ALL photos matching the current filter? This will re-read files, regenerate thumbnails, and re-run AI.'
                : 'Rescan photos matching the current filter? This will check for missing data and run AI.',
            confirmLabel: forceRescan ? 'Force Rescan' : 'Rescan',
            onConfirm: async () => {
                try {
                    // @ts-ignore
                    const photosToRescan = await window.ipcRenderer.invoke('db:getPhotosForRescan', { filter })
                    if (photosToRescan.length > 0) {
                        // Workaround: Wait for current modal to close before opening next one
                        setTimeout(() => {
                            showConfirm({
                                title: 'Proceed with Rescan',
                                description: `Found ${photosToRescan.length} photos. Proceed with ${forceRescan ? 'FORCE ' : ''}Rescan?`,
                                confirmLabel: 'Start Processing',
                                onConfirm: async () => {
                                    console.log(`[UI] User confirmed Rescan Filtered. Count: ${photosToRescan.length}, Force: ${forceRescan}`);
                                    await rescanFiles(photosToRescan, forceRescan);
                                }
                            });
                        }, 200);
                    } else {
                        setTimeout(() => {
                            showAlert({
                                title: 'No Photos Found',
                                description: 'No photo found matching current filter.'
                            });
                        }, 200);
                    }
                } catch (e) {
                    console.error(e)
                    showAlert({
                        title: 'Error',
                        description: 'Failed to fetch photos for rescan.',
                        variant: 'danger'
                    });
                }
            }
        });
    }

    // Custom components for VirtuosoGrid must support refs
    const GridList = useMemo(() => React.forwardRef<HTMLDivElement, any>(({ style, children, ...props }, ref) => (
        <div
            ref={ref}
            {...props}
            style={{ ...style, display: 'flex', flexWrap: 'wrap', gap: '16px' }}
        >
            {children}
        </div>
    )), [])

    const GridItem = useMemo(() => React.forwardRef<HTMLDivElement, any>(({ children, ...props }, ref) => (
        <div
            ref={ref}
            {...props}
            style={{
                ...itemStyle,
                flex: '0 0 auto'
            }}
        >
            {children}
        </div>
    )), [itemStyle])

    // Local state for search to allow debouncing
    const [searchQuery, setSearchQuery] = useState('')

    // Sync local search query with filter when filter changes externally (or initializing)
    useEffect(() => {
        if ('search' in filter && filter.search !== searchQuery) {
            setSearchQuery(filter.search || '')
        }
    }, [filter.search])

    // Debounce search updates
    useEffect(() => {
        if (!('search' in filter)) return

        const timeout = setTimeout(() => {
            if (searchQuery !== filter.search) {
                setFilter({ ...filter, search: searchQuery })
            }
        }, 500)

        return () => clearTimeout(timeout)
    }, [searchQuery])

    const activeFilterPill = useMemo(() => {
        if (filter.initial) return null
        if ('untagged' in filter) return { label: 'Untagged (Review)', clear: () => setFilter({}) }
        if ('tag' in filter && filter.tag) return { label: `Tag: ${filter.tag}`, clear: () => setFilter({}) }
        if ('search' in filter && filter.search) return { label: `Search: ${filter.search}`, clear: () => { setFilter({}); setSearchQuery('') } }
        if ('folder' in filter && filter.folder) {
            const parts = filter.folder.split(/[\\/]/).filter(Boolean)
            const display = parts.length > 2
                ? `${parts[parts.length - 2]} / ${parts[parts.length - 1]}`
                : parts[parts.length - 1] ?? filter.folder
            return { label: `Folder: ${display}`, clear: () => setFilter({}) }
        }
        if ('people' in filter && filter.people && filter.people.length > 0) {
            const person = availablePeople.find((p: any) => p.id === filter.people![0])
            return { label: `Person: ${person ? person.name : `#${filter.people![0]}`}`, clear: () => setFilter({}) }
        }
        return null
    }, [filter, availablePeople])

    return (
        <div className="flex flex-col h-full bg-surface-0">
            {/* Top Bar */}
            <header className="h-14 border-b border-border flex items-center px-4 bg-surface-1/50 backdrop-blur shrink-0 gap-4">
                <h2 className="text-lg font-semibold text-text-primary">Library</h2>

                {/* Filter Dropdown */}
                <div className="flex bg-surface-2 rounded overflow-hidden">
                    <select
                        className="bg-transparent text-text-primary text-sm px-2 py-1 border-none outline-none focus:ring-0 cursor-pointer"
                        value={
                            filter.initial ? 'initial' :
                                ('untagged' in filter ? 'untagged' :
                                    ('tag' in filter ? 'tag' :
                                        ('people' in filter ? 'people' :
                                            ('search' in filter ? 'search' :
                                                ('folder' in filter ? 'folder' : 'all')))))
                        }
                        onChange={(e) => {
                            const mode = e.target.value
                            if (mode === 'untagged') setFilter({ untagged: true })
                            else if (mode === 'all') setFilter({})
                            else if (mode === 'tag') setFilter({ tag: '' })
                            else if (mode === 'search') {
                                setFilter({ search: '' })
                                setSearchQuery('')
                            }
                            else if (mode === 'folder') setFilter({ folder: '' })
                            else if (mode === 'people') setFilter({ people: [] })
                        }}
                    >
                        {filter.initial && <option className="bg-surface-1 text-text-primary" value="initial" disabled>Select Filter...</option>}
                        <option className="bg-surface-1 text-text-primary" value="all">All Photos</option>
                        <option className="bg-surface-1 text-text-primary" value="untagged">Untagged (Review)</option>
                        <option className="bg-surface-1 text-text-primary" value="tag">By Tag</option>
                        <option className="bg-surface-1 text-text-primary" value="people">By Person</option>
                        <option className="bg-surface-1 text-text-primary" value="search">Search (AI)</option>
                        <option className="bg-surface-1 text-text-primary" value="folder">By Folder</option>
                    </select>

                    {/* Tag Selector */}
                    {'tag' in filter && (
                        <select
                            className="bg-surface-3 text-text-primary text-sm px-2 py-1 border-l border-border-strong outline-none focus:ring-0 cursor-pointer"
                            value={filter.tag || ''}
                            onChange={(e) => setFilter({ ...filter, tag: e.target.value })}
                        >
                            <option className="bg-surface-1 text-text-primary" value="">Select Tag...</option>
                            {availableTags.map((t: any) => (
                                <option className="bg-surface-1 text-text-primary" key={t.name} value={t.name}>{t.name} ({t.count})</option>
                            ))}
                        </select>
                    )}

                    {/* Person Selector */}
                    {'people' in filter && (
                        <select
                            className="bg-surface-3 text-text-primary text-sm px-2 py-1 border-l border-border-strong outline-none focus:ring-0 cursor-pointer max-w-[200px]"
                            value={(filter.people && filter.people.length > 0) ? filter.people[0] : ''}
                            onChange={(e) => {
                                const val = e.target.value
                                setFilter({ ...filter, people: val ? [parseInt(val)] : [] })
                            }}
                        >
                            <option className="bg-surface-1 text-text-primary" value="">Select Person...</option>
                            {availablePeople.map((p: any) => (
                                <option className="bg-surface-1 text-text-primary" key={p.id} value={p.id}>{p.name} ({p.face_count})</option>
                            ))}
                        </select>
                    )}

                    {/* Search Input */}
                    {'search' in filter && (
                        <input
                            type="text"
                            className="bg-surface-3 text-text-primary text-sm px-2 py-1 border-l border-border-strong outline-none focus:ring-0 w-32 placeholder-text-secondary"
                            placeholder="e.g. 'dog'"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    )}

                    {/* Folder Selector */}
                    {'folder' in filter && (
                        <select
                            className="bg-surface-3 text-text-primary text-sm px-2 py-1 border-l border-border-strong outline-none focus:ring-0 cursor-pointer max-w-[200px]"
                            value={filter.folder || ''}
                            onChange={(e) => setFilter({ ...filter, folder: e.target.value })}
                        >
                            <option className="bg-surface-1 text-text-primary" value="">Select Folder...</option>
                            {availableFolders.map((t: any) => (
                                t && t.folder ? (
                                    <option className="bg-surface-1 text-text-primary" key={t.folder} value={t.folder} title={t.folder}>
                                        {(() => {
                                            const parts = t.folder.split(/[\\/]/).filter(Boolean)
                                            return parts.length > 2
                                                ? `${parts[parts.length - 2]} / ${parts[parts.length - 1]}`
                                                : parts[parts.length - 1] ?? t.folder
                                        })()}
                                    </option>
                                ) : null
                            ))}
                        </select>
                    )}
                </div>

                {/* Bulk Actions */}
                <div className="flex items-center gap-2 border-l border-border pl-4">
                    <button
                        onClick={() => {
                            setIsSelectionMode(!isSelectionMode)
                            setSelectedIds(new Set())
                        }}
                        className={`text-sm px-3 py-1 rounded transition-colors ${isSelectionMode ? 'bg-accent text-accent-contrast' : 'bg-surface-2 text-text-secondary hover:bg-surface-3'}`}
                    >
                        {isSelectionMode ? 'Done' : 'Select'}
                    </button>

                    {isSelectionMode && (
                        <button
                            onClick={() => {
                                if (selectedIds.size === photos.length) {
                                    setSelectedIds(new Set())
                                } else {
                                    setSelectedIds(new Set(photos.map(p => p.id)))
                                }
                            }}
                            className="text-sm px-3 py-1 rounded bg-surface-2 text-text-secondary hover:bg-surface-3 transition-colors"
                        >
                            {selectedIds.size === photos.length && photos.length > 0 ? 'Deselect All' : 'Select All'}
                        </button>
                    )}

                    {isSelectionMode && selectedIds.size > 0 && (
                        <button
                            onClick={handleRescanSelected}
                            className="bg-accent hover:bg-accent-hover text-accent-contrast px-3 py-1 rounded text-sm transition-colors"
                        >
                            Rescan ({selectedIds.size})
                        </button>
                    )}

                    {isSelectionMode && selectedIds.size > 0 && (
                        <SendToButton source={{ kind: 'photos', ids: Array.from(selectedIds) }} />
                    )}
                    {!isSelectionMode && (
                        <div className="relative flex items-center">
                            <button
                                onClick={() => handleRescanFiltered(false)}
                                title="Rescan matching photos"
                                className="bg-surface-2 hover:bg-surface-3 text-text-secondary px-3 py-1 rounded-l text-sm font-medium transition-colors border-r border-border-strong flex items-center gap-2"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v3.25a1 1 0 11-2 0V13.011a7.002 7.002 0 01-11.266-1.688 1 1 0 01.273-1.266z" clipRule="evenodd" />
                                </svg>
                                Rescan
                            </button>
                            <button
                                onClick={() => setShowFilterScanMenu(!showFilterScanMenu)}
                                className="bg-surface-2 hover:bg-surface-3 text-text-secondary px-1.5 py-1 rounded-r text-sm transition-colors"
                            >
                                <ChevronDownIcon />
                            </button>

                            {showFilterScanMenu && (
                                <div className="absolute top-full left-0 mt-1 w-64 bg-surface-1 border border-border rounded shadow-xl z-50 overflow-hidden ring-1 ring-black ring-opacity-5">
                                    <button
                                        onClick={() => handleRescanFiltered(true)}
                                        className="w-full text-left px-4 py-2.5 text-sm text-text-primary hover:bg-surface-3 hover:text-text-primary transition-colors whitespace-nowrap"
                                    >
                                        Force Rescan
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div >

                < div className="flex items-center gap-2" >
                    {
                        scanErrors.length > 0 && (
                            <button
                                onClick={() => setShowErrors(true)}
                                className="flex items-center gap-1.5 px-2 py-1 bg-danger/50 hover:bg-danger/80 border border-danger/50 rounded transition-colors text-danger"
                                title={`${scanErrors.length} scanning errors`}
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                </svg>
                                <span className="text-xs font-medium">{scanErrors.length}</span>
                            </button>
                        )
                    }
                </div >

                <div className="ml-auto flex items-center gap-2">
                    {/* Search and Scan buttons... */}
                    <input
                        type="text"
                        value={localPath}
                        onChange={e => setLocalPath(e.target.value)}
                        className="bg-surface-0 border border-border rounded px-3 py-1 text-sm w-48 text-text-primary focus:outline-none focus:border-accent transition-colors"
                        placeholder="Folder Path..."
                    />
                    <button
                        onClick={handleBrowse}
                        className="bg-surface-2 hover:bg-surface-3 text-text-primary px-3 py-1.5 rounded text-sm font-medium transition-colors"
                    >
                        Browse
                    </button>
                    <div className="relative flex items-center">
                        <button
                            onClick={() => handleScan(false)}
                            disabled={scanning}
                            className="bg-accent hover:bg-accent-hover text-accent-contrast px-3 py-1.5 rounded-l text-sm font-medium transition-colors disabled:opacity-50 border-r border-accent"
                        >
                            {scanning ? `Scanning...` : 'Scan'}
                        </button>
                        <button
                            disabled={scanning}
                            onClick={() => setShowScanMenu(!showScanMenu)}
                            className="bg-accent hover:bg-accent-hover text-accent-contrast px-1.5 py-1.5 rounded-r text-sm transition-colors disabled:opacity-50"
                        >
                            <ChevronDownIcon />
                        </button>

                        {showScanMenu && (
                            <div className="absolute top-full right-0 mt-1 w-64 bg-surface-1 border border-border rounded shadow-xl z-50 overflow-hidden ring-1 ring-black ring-opacity-5">
                                <button
                                    onClick={() => handleScan(true)}
                                    className="w-full text-left px-4 py-2.5 text-sm text-text-primary hover:bg-surface-3 hover:text-text-primary transition-colors whitespace-nowrap"
                                >
                                    Force Rescan (Check All)
                                </button>
                            </div>
                        )}
                    </div>
                    <button
                        onClick={() => setShowSettings(true)}
                        className="bg-surface-2 hover:bg-surface-3 text-text-secondary p-1.5 rounded transition-colors"
                        title="AI Settings"
                    >
                        <GearIcon className="w-5 h-5" />
                    </button>
                </div>
            </header >

            {activeFilterPill && (
                <div className="px-4 py-2 border-b border-border/50 flex items-center gap-2 bg-surface-1/30 shrink-0">
                    <span className="text-xs text-text-secondary">Active filter:</span>
                    <FilterPill value={activeFilterPill.label} onRemove={activeFilterPill.clear} />
                </div>
            )}

            <SettingsModal
                open={showSettings}
                onOpenChange={setShowSettings}
            />

            {/* Grid Content — containerRef captures Ctrl+scroll for photo size zoom */}
            <div ref={containerRef} className="flex-1 p-4 content-start h-full">
                {photos.length === 0 && !hasMore ? (
                    <>
                        {/* Awaiting sub-filter selection — simple inline prompts */}
                        {('tag' in filter && !filter.tag) ? (
                            <div className="h-full flex items-center justify-center text-text-tertiary">
                                <p className="text-lg">Select a tag from the dropdown above to view photos.</p>
                            </div>
                        ) : ('folder' in filter && !filter.folder) ? (
                            <div className="h-full flex items-center justify-center text-text-tertiary">
                                <p className="text-lg">Select a folder from the dropdown above to view photos.</p>
                            </div>
                        ) : ('people' in filter && (!filter.people || filter.people.length === 0)) ? (
                            <div className="h-full flex items-center justify-center text-text-tertiary">
                                <p className="text-lg">Select a person from the dropdown above to view photos.</p>
                            </div>
                        ) : ('search' in filter && !filter.search) ? (
                            <div className="h-full flex items-center justify-center text-text-tertiary">
                                <p className="text-lg">Start typing to search for photos via AI.</p>
                            </div>
                        ) : ('search' in filter && filter.search) ? (
                            <EmptyState
                                icon={<MagnifyingGlassIcon className="w-12 h-12" />}
                                title={`No results for "${filter.search}"`}
                                description="Try different search terms. Smart Tags searches across AI-generated descriptions."
                            />
                        ) : (filter.initial || Object.keys(filter).length === 0) ? (
                            <EmptyState
                                icon={<ImageIcon className="w-12 h-12" />}
                                title="Your library is empty"
                                description="Scan a folder to start organizing your photos with AI-powered face detection and smart tags."
                                action={{ label: 'Scan Folder', onClick: handleBrowse }}
                            />
                        ) : (
                            <EmptyState
                                icon={<MixerHorizontalIcon className="w-12 h-12" />}
                                title="No photos match this filter"
                                description="Try adjusting your filter criteria or clearing filters to see all photos."
                                action={{ label: 'Clear Filters', onClick: () => setFilter({}) }}
                            />
                        )}
                    </>
                ) : (
                    <VirtuosoGrid
                        style={{ height: '100%' }}
                        totalCount={photos.length}
                        overscan={200}
                        endReached={loadMorePhotos}
                        components={{
                            List: GridList,
                            Item: GridItem,
                            Footer: () => hasMore ? <div className="py-4 text-center text-text-tertiary">Loading more...</div> : null
                        }}
                        itemContent={(index) => {
                            const photo = photos[index]
                            const pathToLoad = photo.preview_cache_path || photo.file_path
                            const webPath = `local-resource://${encodeURIComponent(pathToLoad)}`
                            const isSelected = selectedIds.has(photo.id)

                            return (
                                <div
                                    className={`w-full h-full bg-surface-1 rounded overflow-hidden relative group cursor-pointer ${isSelected ? 'ring-2 ring-accent' : ''}`}
                                    onClick={() => {
                                        if (isSelectionMode) {
                                            toggleSelection(photo.id)
                                        } else {
                                            setViewingPhoto(photo)
                                        }
                                    }}
                                >
                                    <img
                                        src={webPath}
                                        alt=""
                                        className="w-full h-full object-cover transition-transform group-hover:scale-105"
                                        loading="lazy"
                                    />
                                    <div className={`absolute inset-0 bg-black/0 transition-colors ${isSelectionMode ? 'group-hover:bg-black/10' : 'group-hover:bg-black/20'}`} />

                                    {/* Selection Overlay */}
                                    {isSelectionMode && (
                                        <div className="absolute top-2 right-2">
                                            <div className={`w-5 h-5 rounded-full border border-white flex items-center justify-center ${isSelected ? 'bg-accent border-accent' : 'bg-black/30'}`}>
                                                {isSelected && (
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3 text-text-primary" viewBox="0 0 20 20" fill="currentColor">
                                                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                                    </svg>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )
                        }}
                    />
                )}
            </div>


            {/* Error Modal */}
            {
                showErrors && (
                    <ScanErrorsModal onClose={() => setShowErrors(false)} />
                )
            }
        </div >
    )
}
