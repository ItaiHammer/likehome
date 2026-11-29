import { register } from 'node:module'
import { beforeEach, describe, mock, test } from 'node:test'
import assert from 'node:assert/strict'

const ROOT = new URL('../', import.meta.url).href
register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function resolve(s, c, next) {
      if (s.startsWith('@/')) return next(new URL(s.slice(2) + '.ts', ${JSON.stringify(ROOT)}).href, c)
      if (s === 'next/cache') return next(s + '.js', c)
      return next(s, c)
    }`)
)

let authUserId = 'owner-1'
let accountResult = { data: { id: 'owner-1', full_name: 'Claire Vance', account_type: 'business' }, error: null }
let updateResult = { data: [{ id: 'owner-1', full_name: 'Claire Vance' }], error: null }

const getUserId = mock.fn(async () => ({ userId: authUserId }))
const getAccount = mock.fn(async () => accountResult)
const updateAccount = mock.fn(async () => updateResult)
const revalidatePath = mock.fn()

mock.module('@/utils/user', { namedExports: { getUserId } })
mock.module('@/utils/accounts', { namedExports: { getAccount, updateAccount } })
mock.module('next/cache', { namedExports: { revalidatePath } })

const {
  MAX_OWNER_NAME,
  buildOwnerPortfolioStats,
  normalizeOwnerName,
  validateOwnerName,
} = await import('../lib/owner-account.ts')
const { updateOwnerProfile } = await import('../app/property-dashboard/account/actions.ts')

describe('owner-account helpers', () => {
  test('normalizeOwnerName collapses repeated whitespace and trims edges', () => {
    assert.equal(normalizeOwnerName('  Claire   M.   Vance  '), 'Claire M. Vance')
  })

  test('validateOwnerName accepts valid names and rejects empty, non-string, or too-long names', () => {
    assert.deepEqual(validateOwnerName('  Harbor   Host '), { ok: true, fullName: 'Harbor Host' })
    assert.equal(validateOwnerName(null).ok, false)
    assert.equal(validateOwnerName('   ').ok, false)
    assert.equal(validateOwnerName('a'.repeat(MAX_OWNER_NAME)).ok, true)
    assert.equal(validateOwnerName('a'.repeat(MAX_OWNER_NAME + 1)).ok, false)
  })

  test('buildOwnerPortfolioStats renders real totals and falls back to dashes when summary is null', () => {
    const live = buildOwnerPortfolioStats(2, {
      customers: 12,
      repeatCustomers: 4,
      bookings: 19,
      upcoming: 3,
      cancelled: 1,
      revenue: 4250.5,
    })
    assert.deepEqual(live, [
      { label: 'Net room payments', value: '$4,250.50', detail: 'after refunds' },
      { label: 'Reservations', value: '19', detail: '3 upcoming · 1 cancelled' },
      { label: 'Guests hosted', value: '12', detail: '4 repeat guests' },
      { label: 'Active properties', value: '2', detail: '2 listed stays' },
    ])

    const failed = buildOwnerPortfolioStats(1, null)
    assert.equal(failed[0].value, '—')
    assert.equal(failed[1].value, '—')
    assert.equal(failed[2].value, '—')
    assert.deepEqual(failed[3], { label: 'Active properties', value: '1', detail: '1 listed stay' })
  })
})

describe('updateOwnerProfile server action', () => {
  beforeEach(() => {
    authUserId = 'owner-1'
    accountResult = { data: { id: 'owner-1', full_name: 'Claire Vance', account_type: 'business' }, error: null }
    updateResult = { data: [{ id: 'owner-1', full_name: 'Updated Name' }], error: null }
    for (const fn of [getUserId, getAccount, updateAccount, revalidatePath]) fn.mock.resetCalls()
  })

  test('returns signedOut when not authenticated', async () => {
    authUserId = null
    assert.deepEqual(await updateOwnerProfile('New Name'), { status: 'signedOut' })
    assert.equal(updateAccount.mock.callCount(), 0)
  })

  test('returns forbidden for personal accounts', async () => {
    accountResult = { data: { id: 'owner-1', full_name: 'Traveler', account_type: 'personal' }, error: null }
    assert.deepEqual(await updateOwnerProfile('New Name'), { status: 'forbidden' })
    assert.equal(updateAccount.mock.callCount(), 0)
  })

  test('returns invalid for empty or over-limit names without hitting updateAccount', async () => {
    const empty = await updateOwnerProfile('   ')
    assert.equal(empty.status, 'invalid')
    const tooLong = await updateOwnerProfile('x'.repeat(MAX_OWNER_NAME + 1))
    assert.equal(tooLong.status, 'invalid')
    assert.equal(updateAccount.mock.callCount(), 0)
  })

  test('returns unchanged without writing when normalized name matches stored full_name', async () => {
    assert.deepEqual(await updateOwnerProfile('  Claire   Vance  '), {
      status: 'unchanged',
      fullName: 'Claire Vance',
    })
    assert.equal(updateAccount.mock.callCount(), 0)
  })

  test('returns failed when account read fails', async () => {
    accountResult = { data: null, error: { message: 'db down' } }
    const res = await updateOwnerProfile('New Name')
    assert.equal(res.status, 'failed')
  })

  test('returns failed when updateAccount returns an error or empty row array (RLS silent filter)', async () => {
    updateResult = { data: null, error: { message: 'permission denied' } }
    assert.equal((await updateOwnerProfile('New Name')).status, 'failed')
    assert.equal(revalidatePath.mock.callCount(), 0)

    updateResult = { data: [], error: null }
    assert.equal((await updateOwnerProfile('New Name')).status, 'failed')
    assert.equal(revalidatePath.mock.callCount(), 0)
  })

  test('saves valid new name, calls updateAccount with normalized name, and revalidates layout', async () => {
    const res = await updateOwnerProfile('  New   Owner  ')
    assert.deepEqual(res, { status: 'saved', fullName: 'New Owner' })
    assert.equal(updateAccount.mock.callCount(), 1)
    assert.deepEqual(updateAccount.mock.calls[0].arguments, ['owner-1', { full_name: 'New Owner' }])
    assert.equal(revalidatePath.mock.callCount(), 1)
    assert.deepEqual(revalidatePath.mock.calls[0].arguments, ['/', 'layout'])
  })
})
