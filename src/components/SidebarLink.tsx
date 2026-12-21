import { NavLink } from 'react-router-dom'

interface SidebarLinkProps {
    to: string
    icon: React.ReactNode
    children: React.ReactNode
    end?: boolean
    badge?: React.ReactNode
}

/**
 * One entry of the sidebar. The current page is shown by a tint and a 3 px accent bar (not by colour alone) and is announced
 * as the current page; hover is a lighter fill than the tint, so a hovered entry never looks selected.
 */
export function SidebarLink({ to, icon, children, end, badge }: SidebarLinkProps) {
    return (
        <NavLink
            to={to}
            end={end}
            className={({ isActive }) =>
                `relative flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium ${
                    isActive
                        ? 'bg-accent-subtle text-text-primary'
                        : 'text-text-secondary hover:bg-surface-3 hover:text-text-primary'
                }`
            }
        >
            {({ isActive }) => (
                <>
                    {isActive && <span data-testid="current-bar" aria-hidden="true" className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-accent" />}
                    <span aria-hidden="true">{icon}</span>
                    {children}
                    {badge}
                </>
            )}
        </NavLink>
    )
}
