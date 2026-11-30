import { PAGE_ROUTES, ROUTE_PREFIXES } from '@/constants/routes'
import type { AccountType } from '@/utils/accounts'

const BASE = 'http://n'
const NOT_A_TARGET = ['/account-type', '/api/', '/auth/']
const STAY_PUT = ['/account-type', '/auth/error', '/auth/z/error']

// Unlike the auth callback's check, this result goes straight into redirect()
// with no origin in front, so "//x" or "/\x" would leave the site.
export function safeNext(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.startsWith('/')) return null
  if (/[\u0000- \u007f\\]/.test(raw)) return null
  let url: URL
  try {
    url = new URL(raw, BASE)
  } catch {
    return null
  }
  // Dot segments can collapse "/a/..//x" into "//x", so check the cleaned path too
  if (url.origin !== BASE || url.pathname.startsWith('//')) return null
  const path = url.pathname.toLowerCase()
  if (NOT_A_TARGET.some((p) => path === p || path.startsWith(p.endsWith('/') ? p : p + '/'))) return null
  return url.pathname + url.search
}

export function choicePathFor(next: string | null): string {
  return next ? `${PAGE_ROUTES.ACCOUNT_TYPE}?next=${encodeURIComponent(next)}` : PAGE_ROUTES.ACCOUNT_TYPE
}

export function choiceRedirect(pathname: string, search: string): string | null {
  const path = pathname.toLowerCase()
  if (STAY_PUT.includes(path)) return null
  if (path === PAGE_ROUTES.LOGIN) {
    const next = safeNext(new URLSearchParams(search).get('next'))
    return next ? choicePathFor(next) : null
  }
  if (pathname === '/' && !search) return choicePathFor(null)
  return choicePathFor(safeNext(pathname + (search ? `?${search}` : '')))
}

function inAreaOf(path: string, type: AccountType): boolean {
  const lower = new URL(path, BASE).pathname.toLowerCase()
  const disallowed = type === 'personal' ? ROUTE_PREFIXES.BUSINESS : ROUTE_PREFIXES.PERSONAL
  return disallowed.some((prefix) => {
    const p = prefix.toLowerCase()
    return lower === p || lower.startsWith(`${p}/`)
  })
}

export function afterChoicePath(next: unknown, type: AccountType): string {
  const safe = safeNext(next)
  if (!safe || inAreaOf(safe, type)) return '/'
  return safe
}

// Route access (#185) checks the stored type, not the dev override, so following
// next while they disagree would bounce straight back to /account-type
export function landingAfterChoice(
  next: unknown,
  type: AccountType,
  { devRole, realType }: { devRole: string | null; realType: AccountType | null },
): string {
  if (devRole && realType !== type) return '/'
  return afterChoicePath(next, type)
}

export function parseAccountType(value: unknown): AccountType | null {
  return value === 'personal' || value === 'business' ? value : null
}

export type ChoiceOutcome =
  | { kind: 'continue'; type: AccountType }
  | { kind: 'already-set'; type: AccountType }
  | { kind: 'error'; message: string }

const TRY_AGAIN = "We couldn't save that. Try again."

export function choiceOutcome({
  requested,
  error,
  storedType,
}: {
  requested: AccountType
  error: { code?: string | null } | null
  storedType: AccountType | null
}): ChoiceOutcome {
  // A dropped connection can come back as an error with an empty code
  if (!error) return { kind: 'continue', type: requested }
  if (error.code === 'P0001') {
    if (storedType === requested) return { kind: 'continue', type: requested }
    if (storedType) return { kind: 'already-set', type: storedType }
    return { kind: 'error', message: TRY_AGAIN }
  }
  if (error.code === 'P0002') return { kind: 'error', message: "We couldn't find your account. Sign out and sign in again." }
  return { kind: 'error', message: TRY_AGAIN }
}
