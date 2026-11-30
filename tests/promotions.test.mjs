import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

const {
  computeDiscountedRate,
  formatPromotionAnnouncement,
  groupSentAnnouncements,
  readPromotionDrafts,
  resolveAudienceRecipients,
  serializePromotionDrafts,
  toPromotionProperties,
  validatePromotionInput,
} = await import('../lib/promotions.ts')

describe('toPromotionProperties', () => {
  test('maps real Listing fields, multi-room arrays, and zero-room listings without fake defaults', () => {
    const props = toPromotionProperties([
      {
        id: 'h-2',
        ownerId: 'u-1',
        name: 'Pacific Terrace',
        propertyType: 'hotel',
        streetAddress: '10 Beach Way',
        city: 'Santa Cruz',
        region: 'California',
        postalCode: '95060',
        country: 'US',
        description: 'Oceanfront',
        amenities: [],
        photos: [],
        rooms: [
          { id: 'r-1', roomType: 'Oceanfront suite', bedConfiguration: '1 king', maxGuests: 2, roomCount: 3, nightlyRateCents: 22050, description: '' },
          { id: 'r-2', roomType: 'Garden double', bedConfiguration: '2 doubles', maxGuests: 4, roomCount: 2, nightlyRateCents: 16500, description: '' },
        ],
      },
      {
        id: 'h-1',
        ownerId: 'u-1',
        name: 'Alps Chalet',
        propertyType: 'inn',
        streetAddress: '1 Mountain Rd',
        city: 'Kyoto',
        region: '',
        postalCode: '600',
        country: 'JP',
        description: 'Quiet inn',
        amenities: [],
        photos: [],
        rooms: [],
      },
    ])

    assert.equal(props.length, 2)
    assert.deepEqual(props[0], {
      id: 'h-1',
      name: 'Alps Chalet',
      location: 'Kyoto, Japan',
      rooms: [],
    })
    assert.deepEqual(props[1], {
      id: 'h-2',
      name: 'Pacific Terrace',
      location: 'Santa Cruz, California',
      rooms: [
        { id: 'r-1', roomType: 'Oceanfront suite', nightlyRateDollars: 220.5 },
        { id: 'r-2', roomType: 'Garden double', nightlyRateDollars: 165 },
      ],
    })
  })
})

describe('pricing, audience filtering, and validation', () => {
  test('computeDiscountedRate rounds cleanly to cents and clamps bounds', () => {
    assert.equal(computeDiscountedRate(189, 10), 170.1)
    assert.equal(computeDiscountedRate(220, 15), 187)
    assert.equal(computeDiscountedRate(100, 99), 10)
    assert.equal(computeDiscountedRate(100, 1), 95)
  })

  test('resolveAudienceRecipients deduplicates and filters repeat guests', () => {
    const recipients = [
      { account_id: 'g-1', email: 'a@x.com', full_name: 'Alice', last_check_in: '2026-10-01', last_status: 'confirmed' },
      { account_id: 'g-1', email: 'a@x.com', full_name: 'Alice', last_check_in: '2026-10-01', last_status: 'confirmed' },
      { account_id: 'g-2', email: 'b@x.com', full_name: 'Bob', last_check_in: '2026-09-01', last_status: 'confirmed' },
    ]
    const customers = [
      { id: 'g-1', name: 'Alice', email: 'a@x.com', bookings: 2, cancelled: 0, upcoming: 0, nightsStayed: 4, totalSpent: 400, firstStay: '2026-01-01', lastStay: '2026-10-01', nextStay: null, isRepeat: true, listings: ['H'] },
      { id: 'g-2', name: 'Bob', email: 'b@x.com', bookings: 1, cancelled: 0, upcoming: 0, nightsStayed: 2, totalSpent: 200, firstStay: '2026-09-01', lastStay: '2026-09-01', nextStay: null, isRepeat: false, listings: ['H'] },
    ]

    assert.deepEqual(
      resolveAudienceRecipients(recipients, customers, 'all_guests').map((r) => r.account_id),
      ['g-1', 'g-2'],
    )
    assert.deepEqual(
      resolveAudienceRecipients(recipients, customers, 'repeat_guests').map((r) => r.account_id),
      ['g-1'],
    )
  })

  test('validatePromotionInput rejects bad dates, missing rooms, and empty fields while allowing Hotel news without room/dates', () => {
    const bad = validatePromotionInput(
      {
        category: 'Room openings',
        campaignName: ' ',
        subject: ' ',
        message: ' ',
        discountPercent: 10,
        firstEligibleNight: 'not-a-date',
        lastEligibleNight: '2026-11-28',
        hasRoom: false,
      },
      '2026-11-29',
    )
    assert.ok(bad.campaignName)
    assert.ok(bad.subject)
    assert.ok(bad.message)
    assert.ok(bad.room)
    assert.ok(bad.firstEligibleNight)
    assert.ok(bad.lastEligibleNight)

    const inverted = validatePromotionInput(
      {
        category: 'Deal',
        campaignName: 'Winter',
        subject: 'Winter deal',
        message: 'Save on stays',
        discountPercent: 15,
        firstEligibleNight: '2026-12-10',
        lastEligibleNight: '2026-12-05',
        hasRoom: true,
      },
      '2026-11-29',
    )
    assert.equal(inverted.firstEligibleNight, undefined)
    assert.ok(inverted.lastEligibleNight)

    const past = validatePromotionInput(
      {
        category: 'Deal',
        campaignName: 'Past',
        subject: 'Past deal',
        message: 'Save',
        discountPercent: 10,
        firstEligibleNight: '2026-11-20',
        lastEligibleNight: '2026-12-01',
        hasRoom: true,
      },
      '2026-11-29',
    )
    assert.ok(past.firstEligibleNight)

    const newsOk = validatePromotionInput(
      {
        category: 'Hotel news',
        campaignName: 'Renovation note',
        subject: 'New lobby lounge open',
        message: 'Our new lounge is open daily.',
        discountPercent: 10,
        firstEligibleNight: '',
        lastEligibleNight: '',
        hasRoom: false,
      },
      '2026-11-29',
    )
    assert.deepEqual(newsOk, {})
  })
})

describe('announcement formatting, grouping, and owner-scoped drafts', () => {
  test('formatPromotionAnnouncement omits room pricing for Hotel news and formats Deal details cleanly', () => {
    const deal = formatPromotionAnnouncement({
      category: 'Deal',
      propertyName: 'Harbor House',
      message: 'Come back for a quiet midweek stay.',
      discountPercent: 15,
      room: { id: 'r1', roomType: 'Oceanfront suite', nightlyRateDollars: 220 },
      firstEligibleNight: '2027-01-11',
      lastEligibleNight: '2027-01-15',
    })
    assert.equal(deal.headline, '15% off stays at Harbor House')
    assert.match(deal.body, /Featured room: Oceanfront suite — \$187\/night \(15% off standard \$220\/night\)/)
    assert.match(deal.body, /Suggested dates: Jan 11 - 15, 2027/)

    const news = formatPromotionAnnouncement({
      category: 'Hotel news',
      propertyName: 'Harbor House',
      message: 'Breakfast hours are now 7am to 11am.',
      discountPercent: 15,
      room: { id: 'r1', roomType: 'Oceanfront suite', nightlyRateDollars: 220 },
      firstEligibleNight: '2027-01-11',
      lastEligibleNight: '2027-01-15',
    })
    assert.equal(news.headline, 'Update from Harbor House')
    assert.equal(news.body, 'Breakfast hours are now 7am to 11am.')
  })

  test('groupSentAnnouncements batches per-recipient message rows and counts read_at', () => {
    const grouped = groupSentAnnouncements(
      [
        { id: 'm1', hotel_id: 'h1', recipient_id: 'g1', subject: 'Hello', body: 'Body', read_at: '2026-11-29T12:00:00Z', created_at: '2026-11-29T10:00:00.100Z' },
        { id: 'm2', hotel_id: 'h1', recipient_id: 'g2', subject: 'Hello', body: 'Body', read_at: null, created_at: '2026-11-29T10:00:00.250Z' },
        { id: 'm3', hotel_id: 'h1', recipient_id: 'g1', subject: 'Earlier', body: 'Old', read_at: null, created_at: '2026-11-28T10:00:00Z' },
      ],
      new Map([['h1', 'Harbor House']]),
    )
    assert.equal(grouped.length, 2)
    assert.equal(grouped[0].subject, 'Hello')
    assert.equal(grouped[0].recipientCount, 2)
    assert.equal(grouped[0].readCount, 1)
    assert.equal(grouped[0].hotelName, 'Harbor House')
  })

  test('readPromotionDrafts isolates drafts strictly by ownerId', () => {
    const raw = serializePromotionDrafts('owner-a', [
      {
        id: 'd-1',
        propertyId: 'h-1',
        roomId: 'r-1',
        category: 'Deal',
        audience: 'repeat_guests',
        campaignName: 'Secret offer',
        subject: 'Welcome back',
        message: 'Come visit',
        discountPercent: 20,
        firstEligibleNight: '2026-12-10',
        lastEligibleNight: '2026-12-12',
        updatedAt: '2026-11-29T00:00:00Z',
      },
    ])
    assert.equal(readPromotionDrafts(raw, 'owner-a').length, 1)
    assert.deepEqual(readPromotionDrafts(raw, 'owner-b'), [])
    assert.deepEqual(readPromotionDrafts(raw, ''), [])
    assert.deepEqual(readPromotionDrafts('not-json', 'owner-a'), [])

    const oddDiscount = serializePromotionDrafts('owner-a', [
      {
        id: 'd-2',
        propertyId: 'h-1',
        roomId: 'r-1',
        category: 'Deal',
        audience: 'all_guests',
        campaignName: 'Odd',
        subject: 'Odd',
        message: 'Odd',
        discountPercent: 17,
        firstEligibleNight: '2026-12-10',
        lastEligibleNight: '2026-12-12',
        updatedAt: '2026-11-29T00:00:00Z',
      },
    ])
    assert.equal(readPromotionDrafts(oddDiscount, 'owner-a')[0].discountPercent, 10)
  })
})
