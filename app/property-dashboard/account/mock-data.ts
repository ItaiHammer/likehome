import type { OwnerSummary } from "@/lib/hotel-customers";

export interface SampleOwnerAccount {
  fullName: string;
  email: string;
  listingsCount: number;
  summary: OwnerSummary;
}

export const SAMPLE_OWNER_ACCOUNT: SampleOwnerAccount = {
  fullName: "Claire Vance",
  email: "claire@harborhousemonterey.example.com",
  listingsCount: 2,
  summary: {
    customers: 18,
    repeatCustomers: 6,
    bookings: 27,
    upcoming: 4,
    cancelled: 2,
    revenue: 8420,
  },
};
