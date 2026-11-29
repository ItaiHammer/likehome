// Pure helpers for Owner Account validation and portfolio stats (unit-tested with `npm test`).
import { money } from './bookings.ts'
import type { OwnerSummary } from './hotel-customers.ts'

export const MAX_OWNER_NAME = 80

export function normalizeOwnerName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ')
}

export function validateOwnerName(
  raw: unknown,
): { ok: true; fullName: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Enter the name shown on your account.' }
  }
  const normalized = normalizeOwnerName(raw)
  if (!normalized) {
    return { ok: false, error: 'Enter the name shown on your account.' }
  }
  if (normalized.length > MAX_OWNER_NAME) {
    return { ok: false, error: `Name must be ${MAX_OWNER_NAME} characters or fewer.` }
  }
  return { ok: true, fullName: normalized }
}

export type OwnerPortfolioStat = {
  label: string
  value: string
  detail: string
}

const count = (n: number) => n.toLocaleString('en-US')

export function buildOwnerPortfolioStats(
  listingsCount: number,
  summary: OwnerSummary | null,
): OwnerPortfolioStat[] {
  return [
    {
      label: 'Net room payments',
      value: summary ? money(summary.revenue) : '—',
      detail: 'after refunds',
    },
    {
      label: 'Reservations',
      value: summary ? count(summary.bookings) : '—',
      detail: summary
        ? `${count(summary.upcoming)} upcoming · ${count(summary.cancelled)} cancelled`
        : 'Unavailable right now',
    },
    {
      label: 'Guests hosted',
      value: summary ? count(summary.customers) : '—',
      detail: summary ? `${count(summary.repeatCustomers)} repeat guests` : 'Unavailable right now',
    },
    {
      label: 'Active properties',
      value: count(listingsCount),
      detail: listingsCount === 1 ? '1 listed stay' : `${count(listingsCount)} listed stays`,
    },
  ]
}
