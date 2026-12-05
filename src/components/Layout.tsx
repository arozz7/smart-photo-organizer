import { Outlet } from 'react-router-dom'
import {
    HomeIcon, ImageIcon, PersonIcon, GlobeIcon,
    ListBulletIcon, GearIcon, PlusCircledIcon, MagnifyingGlassIcon,
    CopyIcon, MixerHorizontalIcon, ShadowIcon,
} from '@radix-ui/react-icons'
import { useState, useEffect } from 'react'
import StatusBar from './StatusBar'
import { SidebarLink } from './SidebarLink'
import logo from '../assets/spo-compact-on-dark.svg'
import { AIStatusIndicator } from './AIStatusIndicator'
import { useScan } from '../context/ScanContext'
import { useDashboard } from '../context/DashboardContext'
import PhotoDetail from './PhotoDetail'
import { useAppVersion } from '../hooks/useAppVersion'

function useDuplicateCount() {
    const [count, setCount] = useState(0)
    useEffect(() => {
        let cancelled = false
        async function load() {
            try {
                // @ts-ignore
                const res = await window.ipcRenderer.invoke('db:getDuplicateStats')
                if (!cancelled && res.success) {
                    setCount((res.stats.pending_exact ?? 0) + (res.stats.pending_near ?? 0))
                }
            } catch { /* non-critical */ }
        }
        load()
        const id = setInterval(load, 60_000)
        return () => { cancelled = true; clearInterval(id) }
    }, [])
    return count
}

export default function Layout() {
    const { viewingPhoto, setViewingPhoto, navigateToPhoto } = useScan()
    const { hasNewMemories } = useDashboard()
    const appVersion = useAppVersion()
    const duplicateCount = useDuplicateCount()
    return (
        <div className="flex h-screen bg-surface-0 text-text-primary overflow-hidden font-sans">
            {/* Sidebar */}
            <aside className="w-64 bg-surface-1 border-r border-border flex flex-col">
                <div className="p-4 border-b border-border">
                    {/* The short logo ("SPO"); its accessible name is the full name. */}
                    <h1><img src={logo} alt="Smart Photo Organizer" className="h-9 w-auto" /></h1>
                </div>

                <nav className="flex-1 p-2 space-y-1">
                    {/* Core */}
                    <SidebarLink
                        to="/"
                        end
                        icon={<HomeIcon className="w-4 h-4" />}
                        badge={hasNewMemories ? (
                            <span className="w-2 h-2 rounded-full bg-accent flex-shrink-0 ml-auto" title="New memories available" role="img" aria-label="New memories available" />
                        ) : null}
                    >
                        Home
                    </SidebarLink>
                    <SidebarLink to="/library" icon={<ImageIcon className="w-4 h-4" />}>Library</SidebarLink>
                    <SidebarLink to="/search" icon={<MagnifyingGlassIcon className="w-4 h-4" />}>Search</SidebarLink>
                    <SidebarLink to="/people" icon={<PersonIcon className="w-4 h-4" />}>People</SidebarLink>
                    <SidebarLink to="/locations" icon={<GlobeIcon className="w-4 h-4" />}>Locations</SidebarLink>

                    {/* Tools */}
                    <div className="pt-3 mt-3 border-t border-border space-y-1">
                        <SidebarLink to="/create" icon={<PlusCircledIcon className="w-4 h-4" />}>Create</SidebarLink>
                        <SidebarLink to="/compose" icon={<ShadowIcon className="w-4 h-4" />}>Compose</SidebarLink>
                        <SidebarLink to="/queues" icon={<ListBulletIcon className="w-4 h-4" />}>Queues</SidebarLink>
                        <SidebarLink to="/tools" icon={<MixerHorizontalIcon className="w-4 h-4" />}>Tools</SidebarLink>
                        <SidebarLink
                            to="/duplicates"
                            icon={<CopyIcon className="w-4 h-4" />}
                            badge={duplicateCount > 0 ? (
                                <span
                                    className="ml-auto px-1.5 py-0.5 rounded-full text-xs font-semibold bg-warning text-surface-0 tabular-nums"
                                    aria-label={`${duplicateCount} duplicates to review`}
                                >
                                    {duplicateCount > 99 ? '99+' : duplicateCount}
                                </span>
                            ) : null}
                        >
                            Duplicates
                        </SidebarLink>
                    </div>

                    {/* System */}
                    <div className="pt-3 mt-3 border-t border-border space-y-1">
                        <SidebarLink to="/settings" icon={<GearIcon className="w-4 h-4" />}>Settings</SidebarLink>
                    </div>
                </nav>

                <div className="p-4 border-t border-border space-y-2">
                    <AIStatusIndicator />
                    <p className="text-xs text-text-tertiary">{appVersion}</p>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 overflow-hidden relative flex flex-col">
                <div className="flex-1 overflow-hidden relative">
                    <Outlet />
                </div>
                <StatusBar />

                {viewingPhoto && (
                    <PhotoDetail
                        photo={viewingPhoto}
                        onClose={() => setViewingPhoto(null)}
                        onNext={() => navigateToPhoto(1)}
                        onPrev={() => navigateToPhoto(-1)}
                    />
                )}
            </main>
        </div>
    )
}
