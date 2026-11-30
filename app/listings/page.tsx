import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SkyBackground } from "@/app/_components/SkyBackground";
import { Button } from "@/app/_components/ui";
import { PAGE_ROUTES } from "@/constants/routes";
import type { Listing } from "@/types/listing";
import { getCurrentUser } from "@/utils/current-user";
import { getViewer } from "@/utils/viewer";
import { getAccount } from "@/utils/accounts";
import { getMyListings } from "@/utils/listings";
import { guestToday } from "@/utils/guest-today";
import { CALENDAR_ANCHOR, calendarDateParam } from "@/lib/owner-calendar";
import { OwnerSidebar } from "@/app/property-dashboard/_components/OwnerSidebar";
import { EmptyListings } from "./_components/EmptyListings";
import { ListingsCalendar, ListingsCalendarSkeleton } from "./_components/ListingsCalendar";
import { ListingCreationToast } from "./_components/ListingCreationToast";
import { ListingRow } from "./_components/ListingRow";

export const metadata: Metadata = { title: "My listings - LikeHome" };

type Props = {
  searchParams: Promise<{ created?: string; date?: string; stay?: string }>;
};

export default async function MyListingsPage({ searchParams }: Props) {
  const user = await getCurrentUser();
  if (!user) redirect(PAGE_ROUTES.LOGIN);
  const viewer = await getViewer();
  if (viewer.role === "unchosen") redirect(PAGE_ROUTES.ACCOUNT_TYPE);
  if (viewer.role !== "business") redirect(PAGE_ROUTES.AUTHORIZATION_ERROR);

  const { created, date, stay } = await searchParams;
  const { data, error } = await getMyListings(user.id);
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Listings unavailable");
  const listings: Listing[] = data;

  const { data: account } = await getAccount(user.id);
  const ownerName =
    typeof account?.full_name === "string" && account.full_name.trim()
      ? account.full_name.trim()
      : "Property owner";
  const ownerEmail = typeof account?.email === "string" ? account.email : null;

  // The calendar opens on ?date= (the homepage's day tiles link there), else the owner's today; ?stay= opens that guest
  const today = await guestToday();
  const calendarDate = calendarDateParam(date) ?? today;

  const toastKind = created === "1" ? "created" : null;

  return (
    <main className="flex flex-1 flex-col">
      <section className="relative isolate pt-12 pb-16 sm:pt-16 sm:pb-20">
        <div className="absolute inset-0 -z-10 overflow-hidden [mask-image:linear-gradient(to_bottom,black_45%,transparent)]">
          <SkyBackground />
        </div>
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-blue">Property management</p>
          <h1 className="font-serif text-[44px] leading-[52px] text-ink sm:text-[56px] sm:leading-[64px]">My listings</h1>
          <p className="mt-2 text-lg leading-7 text-slate">Manage your properties and keep their details up to date.</p>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-6xl flex-1 items-start gap-6 px-4 pb-12 sm:px-6 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-8">
        <OwnerSidebar active="listings" name={ownerName} email={ownerEmail} className="w-full lg:sticky lg:top-5" />
        <div className="min-w-0 space-y-5">
          {listings.length > 0 && (
            <div id={CALENDAR_ANCHOR} className="scroll-mt-6">
              <Suspense fallback={<ListingsCalendarSkeleton />}>
                <ListingsCalendar listings={listings} today={today} date={calendarDate} stay={stay} />
              </Suspense>
            </div>
          )}
          {listings.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <Button href="/listings/new" className="ml-auto shrink-0 whitespace-nowrap">
                <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M10 4v12M4 10h12" />
                </svg>
                Add property
              </Button>
            </div>
          )}

          {listings.length > 0 ? (
            <ul className="space-y-4">
              {listings.map((listing, index) => (
                <ListingRow key={listing.id} listing={listing} index={index} />
              ))}
            </ul>
          ) : (
            // EmptyListings has its own Add property button. Do not duplicate it above.
            <EmptyListings />
          )}
        </div>
      </div>
      <ListingCreationToast kind={toastKind} />
    </main>
  );
}
