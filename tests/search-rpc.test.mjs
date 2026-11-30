// Tests for the search_hotels arguments utils/search.ts sends — run with `npm test`
// The Supabase client is mocked; search-backend.test.mjs mocks this module, so it can't see these.
import { register } from 'node:module'
import { test, mock, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// Node can't resolve Next's `@/` alias or extensionless `next/headers`, so map them here.
const ROOT = new URL('../', import.meta.url).href
register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function resolve(s, c, next) {
      if (s.startsWith('@/')) return next(new URL(s.slice(2) + '.ts', ${JSON.stringify(ROOT)}).href, c)
      if (s === 'next/headers') return next('next/headers.js', c)
      return next(s, c)
    }`)
)

let responses = []
const rpc = mock.fn(async () => responses.shift() ?? ({ data: [{ total_count: 1 }], error: null }))
mock.module('next/headers', { namedExports: { cookies: async () => ({}) } })
mock.module('@/utils/supabase/server', { namedExports: { createClient: () => ({ rpc }) } })

const { searchAvailableHotels } = await import('../utils/search.ts')
const { search } = await import('../app/search/search.ts')

const argsOfCall = () => {
  const [name, args] = rpc.mock.calls[0].arguments
  assert.equal(name, 'search_hotels')
  return args
}

beforeEach(() => {
  rpc.mock.resetCalls()
  responses = []
})

// The names must match search_hotels.sql: PostgREST picks the function by its argument names
test('every search_hotels argument but p_liteapi_ids is sent, as null when not given', async () => {
  await searchAvailableHotels({})
  assert.deepEqual(argsOfCall(), {
    p_query: null, p_city: null, p_region: null, p_country: null, p_check_in: null, p_check_out: null,
    p_guests: null, p_adults: null, p_children: null, p_min_price: null, p_max_price: null, p_min_rating: null,
    p_num_beds: null, p_bed_size: null, p_tags: null, p_sort: 'recommended', p_limit: 21, p_offset: 0,
  })
})

test('adults and children reach search_hotels as p_adults and p_children', async () => {
  await searchAvailableHotels({ guests: 4, adults: 2, children: 2 })
  const args = argsOfCall()
  assert.deepEqual([args.p_guests, args.p_adults, args.p_children], [4, 2, 2])

  rpc.mock.resetCalls()
  await searchAvailableHotels({ guests: 2, adults: 2, children: 0 })
  assert.equal(argsOfCall().p_children, 0, 'no children is a real 0, not null')
})

test('LiteAPI ids are sent only when there are some', async () => {
  await searchAvailableHotels({ liteapi_ids: ['lp1', 'lp2'] })
  assert.deepEqual(argsOfCall().p_liteapi_ids, ['lp1', 'lp2'])

  rpc.mock.resetCalls()
  await searchAvailableHotels({ liteapi_ids: [] })
  assert.equal('p_liteapi_ids' in argsOfCall(), false)
})

test('hotel names and partial names use the text query when no city matches', async () => {
  for (const where of ['DEMO SHOWCASE - San Jose', 'showcase', '  ShOwCaSe  ']) {
    rpc.mock.resetCalls()
    responses.push({ data: [], error: null })
    const hotel = { id: 'hotel-1', name: 'DEMO SHOWCASE - San Jose', total_count: 1 }
    responses.push({ data: [hotel], error: null })
    const result = await search({ where })
    assert.equal(rpc.mock.callCount(), 2)
    const fallback = rpc.mock.calls[1].arguments[1]
    assert.equal(fallback.p_query, where.trim())
    assert.equal(fallback.p_city, null)
    assert.deepEqual(result.results.data, [hotel])
  }
})

test('name search keeps dates, guests, filters, sorting and pagination', async () => {
  responses.push({ data: [], error: null })
  responses.push({ data: [], error: null })
  await search({
    where: 'Showcase', checkIn: '2099-01-10', checkOut: '2099-01-11',
    adults: '2', children: '1', minPrice: '80', maxPrice: '120',
    minRating: '3', numBeds: '1', bedSize: 'Queen', tags: ['Pool'], sort: 'price-low',
  }, { page: 2, pageSize: 20 })
  assert.equal(rpc.mock.callCount(), 3)
  assert.equal(rpc.mock.calls[1].arguments[1].p_offset, 0)
  assert.deepEqual(rpc.mock.calls[2].arguments[1], {
    p_query: 'Showcase', p_city: null, p_region: null, p_country: null,
    p_check_in: '2099-01-10', p_check_out: '2099-01-11',
    p_guests: 3, p_adults: 2, p_children: 1, p_min_price: 80, p_max_price: 120,
    p_min_rating: 3, p_num_beds: 1, p_bed_size: 'Queen', p_tags: ['Pool'],
    p_sort: 'price-low', p_limit: 20, p_offset: 20,
  })
})

test('matching cities keep exact city filters and do not search descriptions', async () => {
  await search({ where: 'San Jose' })
  assert.equal(rpc.mock.callCount(), 1)
  assert.equal(argsOfCall().p_query, null)
  assert.equal(argsOfCall().p_city, 'San Jose')
})

test('a page past the last city result does not become a name search', async () => {
  responses.push({ data: [], error: null })
  await search({ where: 'San Jose' }, { page: 3, pageSize: 20 })
  assert.equal(rpc.mock.callCount(), 2)
  assert.equal(rpc.mock.calls[1].arguments[1].p_city, 'San Jose')
  assert.equal(rpc.mock.calls[1].arguments[1].p_query, null)
  assert.equal(rpc.mock.calls[1].arguments[1].p_offset, 0)
})

test('blank, qualified destinations and LiteAPI places do not fall back', async () => {
  for (const [where, ids] of [
    ['', undefined], ['   ', undefined], ['Paris, France', undefined], ['San Jose', ['lp1']],
  ]) {
    rpc.mock.resetCalls()
    responses.push({ data: [], error: null })
    await search({ where }, undefined, ids)
    assert.equal(rpc.mock.callCount(), 1, where)
    assert.equal(argsOfCall().p_query, null)
  }
})

test('city lookup errors are returned without retrying as name searches', async () => {
  for (const page of [1, 2]) {
    rpc.mock.resetCalls()
    const error = { message: 'Database unavailable' }
    if (page === 2) responses.push({ data: [], error: null })
    responses.push({ data: null, error })
    const result = await search({ where: 'Showcase' }, { page })
    assert.equal(rpc.mock.callCount(), page)
    assert.equal(result.results.error, error)
  }
})
