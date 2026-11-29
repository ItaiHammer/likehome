// Pure helpers for Owner Promotions (no Next.js / Supabase imports so `npm test` runs them directly).
import { formatStayDates, money } from './bookings.ts'
import type { HotelCustomer } from './hotel-customers.ts'
import { formatLocation } from './listing-display.ts'
import type { Listing } from '../types/listing.ts'
import type { HotelRecipient, Message } from '../types/messages.ts'

export const PROMOTION_CATEGORIES = ['Room openings', 'Deal', 'Hotel news'] as const
export type PromotionCategory = (typeof PROMOTION_CATEGORIES)[number]

export type PromotionAudience = 'all_guests' | 'repeat_guests'

export const DISCOUNT_OPTIONS = [10, 15, 20, 25] as const

export const MAX_CAMPAIGN_NAME = 80
export const MAX_PROMOTION_SUBJECT = 120
export const MAX_PROMOTION_MESSAGE = 600

export type PromotionRoomOption = {
  id: string
  roomType: string
  nightlyRateDollars: number
}

export type PromotionPropertyOption = {
  id: string
  name: string
  location: string
  rooms: PromotionRoomOption[]
}

export type PromotionDraft = {
  id: string
  propertyId: string
  roomId: string
  category: PromotionCategory
  audience: PromotionAudience
  campaignName: string
  subject: string
  message: string
  discountPercent: number
  firstEligibleNight: string
  lastEligibleNight: string
  updatedAt: string
}

export type SentAnnouncementGroup = {
  key: string
  hotelId: string
  hotelName: string
  subject: string
  body: string
  createdAt: string
  recipientCount: number
  readCount: number
}

export const PROMOTION_DRAFTS_KEY = 'lh_promotion_drafts'

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function isValidIsoCalendarDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  )
}

export function toPromotionProperties(listings: Listing[]): PromotionPropertyOption[] {
  return listings
    .map((listing) => ({
      id: listing.id,
      name: listing.name,
      location: formatLocation(listing) || 'Location not listed',
      rooms: listing.rooms.map((room) => ({
        id: room.id,
        roomType: room.roomType,
        nightlyRateDollars: Math.round(room.nightlyRateCents) / 100,
      })),
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function computeDiscountedRate(rateDollars: number, discountPercent: number): number {
  const safeRate = Math.max(0, Number(rateDollars) || 0)
  const safeDiscount = Math.min(90, Math.max(5, Number(discountPercent) || 10))
  return Math.round(safeRate * (1 - safeDiscount / 100) * 100) / 100
}

export function resolveAudienceRecipients(
  recipients: HotelRecipient[],
  customers: HotelCustomer[],
  audience: PromotionAudience,
): HotelRecipient[] {
  const unique: HotelRecipient[] = []
  const seen = new Set<string>()
  for (const r of recipients) {
    if (!r.account_id || seen.has(r.account_id)) continue
    seen.add(r.account_id)
    unique.push(r)
  }
  if (audience === 'all_guests') return unique
  const repeatIds = new Set(customers.filter((c) => c.isRepeat).map((c) => c.id))
  return unique.filter((r) => repeatIds.has(r.account_id))
}

export function validatePromotionInput(
  input: {
    category: PromotionCategory
    campaignName: string
    subject: string
    message: string
    discountPercent: number
    firstEligibleNight: string
    lastEligibleNight: string
    hasRoom: boolean
  },
  today: string,
): Record<string, string> {
  const errors: Record<string, string> = {}
  const cleanName = input.campaignName.trim()
  const cleanSubject = input.subject.trim()
  const cleanMessage = input.message.trim()

  if (!cleanName) errors.campaignName = 'Enter a campaign name for your records.'
  else if (cleanName.length > MAX_CAMPAIGN_NAME) {
    errors.campaignName = `Campaign name must be ${MAX_CAMPAIGN_NAME} characters or fewer.`
  }

  if (!cleanSubject) errors.subject = 'Enter an inbox subject line.'
  else if (cleanSubject.length > MAX_PROMOTION_SUBJECT) {
    errors.subject = `Subject must be ${MAX_PROMOTION_SUBJECT} characters or fewer.`
  }

  if (!cleanMessage) errors.message = 'Write a message for your guests.'
  else if (cleanMessage.length > MAX_PROMOTION_MESSAGE) {
    errors.message = `Message must be ${MAX_PROMOTION_MESSAGE} characters or fewer.`
  }

  if (input.category !== 'Hotel news') {
    if (!input.hasRoom) {
      errors.room = 'Add a room to this property first, or switch to Hotel news.'
    }

    const first = input.firstEligibleNight.trim()
    const last = input.lastEligibleNight.trim()

    if (!isValidIsoCalendarDate(first)) {
      errors.firstEligibleNight = 'Choose a valid start date.'
    } else if (first < today) {
      errors.firstEligibleNight = 'Start date cannot be in the past.'
    }

    if (!isValidIsoCalendarDate(last)) {
      errors.lastEligibleNight = 'Choose a valid end date.'
    } else if (last < today) {
      errors.lastEligibleNight = 'End date cannot be in the past.'
    } else if (isValidIsoCalendarDate(first) && last < first) {
      errors.lastEligibleNight = 'End date cannot be before the start date.'
    }
  }

  return errors
}

export function formatPromotionAnnouncement(input: {
  category: PromotionCategory
  propertyName: string
  message: string
  discountPercent: number
  room: PromotionRoomOption | null
  firstEligibleNight: string
  lastEligibleNight: string
}): { headline: string; body: string } {
  const safeDiscount = Math.min(90, Math.max(5, Number(input.discountPercent) || 10))
  const headline =
    input.category === 'Room openings'
      ? `Room openings at ${input.propertyName}`
      : input.category === 'Deal'
        ? `${safeDiscount}% off stays at ${input.propertyName}`
        : `Update from ${input.propertyName}`

  const lines: string[] = [input.message.trim()]

  if (input.category !== 'Hotel news' && input.room) {
    const discounted = computeDiscountedRate(input.room.nightlyRateDollars, safeDiscount)
    const standardText = money(input.room.nightlyRateDollars)
    const discountedText = money(discounted)

    lines.push('')
    lines.push(
      `Featured room: ${input.room.roomType} — ${discountedText}/night (${safeDiscount}% off standard ${standardText}/night)`,
    )

    if (
      isValidIsoCalendarDate(input.firstEligibleNight) &&
      isValidIsoCalendarDate(input.lastEligibleNight)
    ) {
      const dateText =
        input.firstEligibleNight === input.lastEligibleNight
          ? formatStayDates(input.firstEligibleNight, input.firstEligibleNight).split(' - ')[0] +
            `, ${input.firstEligibleNight.slice(0, 4)}`
          : formatStayDates(input.firstEligibleNight, input.lastEligibleNight)
      lines.push(`Suggested dates: ${dateText}`)
    }

    lines.push('Check live room availability on LikeHome when booking.')
  }

  return { headline, body: lines.join('\n') }
}

export function groupSentAnnouncements(
  messages: Message[],
  propertyNames: Map<string, string>,
): SentAnnouncementGroup[] {
  const groups = new Map<string, SentAnnouncementGroup>()

  for (const m of messages) {
    const key = `${m.hotel_id}::${m.created_at.slice(0, 19)}::${m.subject}::${m.body}`
    const existing = groups.get(key)
    const isRead = Boolean(m.read_at)
    if (existing) {
      existing.recipientCount += 1
      if (isRead) existing.readCount += 1
    } else {
      groups.set(key, {
        key,
        hotelId: m.hotel_id,
        hotelName: m.hotels?.name ?? propertyNames.get(m.hotel_id) ?? 'Property',
        subject: m.subject,
        body: m.body,
        createdAt: m.created_at,
        recipientCount: 1,
        readCount: isRead ? 1 : 0,
      })
    }
  }

  return [...groups.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

function asDraft(entry: unknown): PromotionDraft | null {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null
  const r = entry as Record<string, unknown>
  if (
    typeof r.id !== 'string' ||
    typeof r.propertyId !== 'string' ||
    typeof r.roomId !== 'string' ||
    typeof r.campaignName !== 'string' ||
    typeof r.subject !== 'string' ||
    typeof r.message !== 'string'
  ) {
    return null
  }
  const category: PromotionCategory = PROMOTION_CATEGORIES.includes(r.category as PromotionCategory)
    ? (r.category as PromotionCategory)
    : 'Room openings'
  const audience: PromotionAudience = r.audience === 'repeat_guests' ? 'repeat_guests' : 'all_guests'
  const discountPercent =
    typeof r.discountPercent === 'number' &&
    DISCOUNT_OPTIONS.includes(r.discountPercent as (typeof DISCOUNT_OPTIONS)[number])
      ? r.discountPercent
      : 10
  return {
    id: r.id,
    propertyId: r.propertyId,
    roomId: r.roomId,
    category,
    audience,
    campaignName: r.campaignName,
    subject: r.subject,
    message: r.message,
    discountPercent,
    firstEligibleNight: typeof r.firstEligibleNight === 'string' ? r.firstEligibleNight : '',
    lastEligibleNight: typeof r.lastEligibleNight === 'string' ? r.lastEligibleNight : '',
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : '',
  }
}

export function readPromotionDrafts(raw: string | null, ownerId: string): PromotionDraft[] {
  if (!ownerId || !raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return []
    const record = parsed as { owner?: unknown; drafts?: unknown }
    if (record.owner !== ownerId || !Array.isArray(record.drafts)) return []
    return record.drafts.flatMap((item) => {
      const draft = asDraft(item)
      return draft ? [draft] : []
    })
  } catch {
    return []
  }
}

export function serializePromotionDrafts(ownerId: string, drafts: PromotionDraft[]): string {
  return JSON.stringify({ owner: ownerId, drafts })
}
