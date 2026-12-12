import type { User } from '../../shared/contracts'

export type Workspace = 'attendee' | 'organizer'
export const hasStudio = (user: User) => user.role === 'admin' || !!user.workspaceRole
export const studioHome = (user: User) =>
  user.workspaceRole === 'staff' ? 'organizer/guests' : 'organizer'
export const accountFlow = (page: string) => /^(mailbox|recover|reset|verify)(\/|$)/.test(page)

export function workspaceRoute(
  user: User,
  hash: string,
): { workspace: Workspace; page: string; hash: string } {
  const [prefix, ...rest] = hash.split('/')
  if (prefix === 'organizer') {
    if (!hasStudio(user)) return { workspace: 'attendee' as const, page: 'restricted', hash }
    const page = rest.join('/') || (user.workspaceRole === 'staff' ? 'guests' : 'overview')
    return {
      workspace: 'organizer' as const,
      page,
      hash: page === 'overview' ? 'organizer' : 'organizer/' + page,
    }
  }
  if (prefix === 'attendee')
    return {
      workspace: 'attendee' as const,
      page: rest.join('/') || 'discover',
      hash: 'attendee/' + (rest.join('/') || 'discover'),
    }
  // Old bookmarks for shared utilities open in the account's default workspace.
  if (
    hasStudio(user) &&
    (!hash || prefix === 'help' || prefix === 'profile' || accountFlow(hash))
  ) {
    return workspaceRoute(user, hash ? 'organizer/' + hash : studioHome(user))
  }
  return {
    workspace: 'attendee' as const,
    page: hash || 'discover',
    hash: 'attendee/' + (hash || 'discover'),
  }
}
