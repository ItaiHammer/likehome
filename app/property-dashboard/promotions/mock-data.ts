import type { HotelCustomer } from "@/lib/hotel-customers";
import type { PromotionDraft, PromotionPropertyOption } from "@/lib/promotions";
import type { HotelRecipient, Message } from "@/types/messages";

export const SAMPLE_PROMOTION_PROPERTIES: PromotionPropertyOption[] = [
  {
    id: "harbor-house",
    name: "Harbor House",
    location: "Monterey, California",
    rooms: [
      { id: "hh-king", roomType: "Coastal king", nightlyRateDollars: 189 },
      { id: "hh-suite", roomType: "Bayview suite", nightlyRateDollars: 245 },
    ],
  },
  {
    id: "pacific-terrace",
    name: "Pacific Terrace",
    location: "Santa Cruz, California",
    rooms: [
      { id: "pt-suite", roomType: "Oceanfront suite", nightlyRateDollars: 220 },
    ],
  },
];

export const SAMPLE_RECIPIENTS_BY_HOTEL: Record<string, HotelRecipient[]> = {
  "harbor-house": [
    {
      account_id: "sample-guest-1",
      email: "elena@example.com",
      full_name: "Elena Kowalski",
      last_check_in: "2026-10-14",
      last_status: "confirmed",
    },
    {
      account_id: "sample-guest-2",
      email: "marcus@example.com",
      full_name: "Marcus Chen",
      last_check_in: "2026-09-02",
      last_status: "confirmed",
    },
  ],
  "pacific-terrace": [
    {
      account_id: "sample-guest-1",
      email: "elena@example.com",
      full_name: "Elena Kowalski",
      last_check_in: "2026-08-19",
      last_status: "confirmed",
    },
  ],
};

export const SAMPLE_CUSTOMERS_BY_HOTEL: Record<string, HotelCustomer[]> = {
  "harbor-house": [
    {
      id: "sample-guest-1",
      name: "Elena Kowalski",
      email: "elena@example.com",
      bookings: 3,
      cancelled: 0,
      upcoming: 1,
      nightsStayed: 6,
      totalSpent: 1134,
      firstStay: "2025-11-10",
      lastStay: "2026-10-14",
      nextStay: "2026-12-18",
      isRepeat: true,
      listings: ["Harbor House"],
    },
    {
      id: "sample-guest-2",
      name: "Marcus Chen",
      email: "marcus@example.com",
      bookings: 1,
      cancelled: 0,
      upcoming: 0,
      nightsStayed: 2,
      totalSpent: 378,
      firstStay: "2026-09-02",
      lastStay: "2026-09-02",
      nextStay: null,
      isRepeat: false,
      listings: ["Harbor House"],
    },
  ],
  "pacific-terrace": [
    {
      id: "sample-guest-1",
      name: "Elena Kowalski",
      email: "elena@example.com",
      bookings: 2,
      cancelled: 0,
      upcoming: 0,
      nightsStayed: 4,
      totalSpent: 880,
      firstStay: "2026-03-04",
      lastStay: "2026-08-19",
      nextStay: null,
      isRepeat: true,
      listings: ["Pacific Terrace"],
    },
  ],
};

export const SAMPLE_DRAFTS: PromotionDraft[] = [
  {
    id: "sample-draft-1",
    propertyId: "harbor-house",
    roomId: "hh-king",
    category: "Room openings",
    audience: "all_guests",
    campaignName: "Coastal weekend openings",
    subject: "Coastal king rooms opened up at Harbor House",
    message:
      "A few Coastal king rooms recently opened up in Monterey. Message us anytime if you would like to plan another coastal weekend.",
    discountPercent: 10,
    firstEligibleNight: "2026-12-06",
    lastEligibleNight: "2026-12-09",
    updatedAt: "2026-11-27T18:00:00.000Z",
  },
];

export const SAMPLE_SENT_MESSAGES: Message[] = [
  {
    id: "sample-msg-hh-1",
    hotel_id: "harbor-house",
    recipient_id: "sample-guest-1",
    subject: "Last-minute bayview openings at Harbor House",
    body: "A few Coastal king rooms opened up for next weekend in Monterey.\n\nFeatured room: Coastal king — $170.10/night (10% off standard $189/night)\nSuggested dates: Dec 12 - 14, 2026\nCheck live room availability on LikeHome when booking.",
    read_at: null,
    created_at: "2026-11-26T16:00:00.000Z",
    hotels: { name: "Harbor House" },
  },
  {
    id: "sample-msg-1",
    hotel_id: "pacific-terrace",
    recipient_id: "sample-guest-1",
    subject: "Midweek oceanfront offer at Pacific Terrace",
    body: "Treat yourself to a quiet midweek stay in Santa Cruz.\n\nFeatured room: Oceanfront suite — $187/night (15% off standard $220/night)\nSuggested dates: Jan 11 - 15, 2027\nCheck live room availability on LikeHome when booking.",
    read_at: "2026-11-24T19:30:00.000Z",
    created_at: "2026-11-24T17:00:00.000Z",
    hotels: { name: "Pacific Terrace" },
  },
];
