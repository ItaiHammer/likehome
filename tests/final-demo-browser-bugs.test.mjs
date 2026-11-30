import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { toAccountTransaction } from '../lib/transaction-display.ts'

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('account transaction keys match the IDs returned by the booking history RPC', () => {
  const data = toAccountTransaction({
    transaction_id: '1234', amount: '20', transaction_type: 'charge', status: 'completed', created_at: '2026-11-29T00:00:00Z',
  })
  assert.equal(data.id, '1234')
  assert.equal((source('app/MyBookings/_components/AccountTabContent.tsx').match(/key=\{tx\.id\}/g) ?? []).length, 2)
})

test('checkout reward cards fit narrow viewports and do not cut off points-needed text', () => {
  const carousel = source('app/_components/rewards/RewardCarousel.tsx')
  const card = source('app/_components/rewards/RewardCard.tsx')
  // Widths follow the checkout section, not the overall viewport.
  // On larger sections, three equal-width cards and both 12px gaps fit exactly.
  assert.match(carousel, /className="@container min-w-0"/)
  assert.match(carousel, /w-\[min\(100%,240px\)\]/)
  assert.match(carousel, /@\[370px\]:w-\[calc\(\(100%-12px\)\/2\)\]/)
  assert.match(carousel, /@\[510px\]:w-\[calc\(\(100%-24px\)\/3\)\]/)
  assert.doesNotMatch(carousel, /sm:w-\[180px\]/)
  assert.match(card, /min-w-0 flex-col rounded-lg border p-2\.5/)
  assert.match(card, /mt-4 min-w-0 px-1/)
  assert.match(carousel, /overflow-x-auto/)
  assert.match(card, /text-center text-xs font-semibold leading-4/)
  assert.doesNotMatch(card, /whitespace-nowrap/)
})
