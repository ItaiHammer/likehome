"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PAGE_ROUTES } from "@/constants/routes";
import { bookingChangePaymentNote, bookingCode, changeBlocker, datesProblem, findOverlap, formatStayDates, money, overlapMessage, partyLabel, TOO_CLOSE_TO_CHANGE, type OtherStay } from "@/lib/bookings";
import { calculateTotalPrice, MAX_NIGHTS, todayInTimeZone } from "@/utils/reservation-logic";
import { browserTimeZone, formatDate, nightsBetween, todayISO } from "../../_components/dates";
import { isMotionReduced } from "../../_components/motion";
import { buttonPrimary, buttonSecondary, FormError, Stepper } from "../../_components/ui";
import type { Offer, Room } from "../../_data/stays";
import { DateRangePicker } from "../../reserve/[slug]/DateRangePicker";
import { GuestsField } from "../../reserve/[slug]/GuestsField";
import { RoomOptions } from "../../reserve/[slug]/RoomOptions";
import { StayOffers } from "../../reserve/[slug]/StayOffers";
import { IdealFor } from "../../reserve/[slug]/IdealFor";
import { useBookedNightsLookup } from "../../reserve/[slug]/useBookedNightsLookup";
import { blockedOffsets as calendarBlockedOffsets, BLOCKED_NOTE, freeUnitId, markBookedRooms, mergeBookedNights, roomProblem, withoutStay, type BookedWindow } from "@/lib/room-availability";
import { HotelPhoto } from "../_components/HotelPhoto";
import { PhotoGallery } from "../../reserve/[slug]/PhotoGallery";
import { displayRoomName } from "../../reserve/[slug]/roomDisplay";
import { bookingDisplayName } from "../_components/bookingDisplayName";
import { SaveHotelButton } from "../../_components/SaveHotelButton";

export type BookingToChange = {
  id: string;
  hotelId: string;
  hotelName: string;
  location: string;
  photoUrl: string | null;
  checkIn: string;
  checkOut: string;
  guests: number;
  /** How many of the guests are children */
  children: number;
  roomId: string;
  total: number;
  hasInsurance?: boolean;
  /** Why the booking can't be changed, or null when it can */
  blocker: string | null;
  livePrices: boolean;
};

type Stay = { checkIn: string; checkOut: string; guests: number; children: number; roomId: string; total: number };
type LivePrices = { key: string; byId: Record<string, Partial<Room>> };
type Errors = { dates?: string; guests?: string; form?: string; signIn?: boolean };

const noSubscribe = () => () => {};
const nightsLabel = (n: number) => `${n} ${n === 1 ? "night" : "nights"}`;

// Change the dates, room or guests of a booking through PATCH /api/reservations/[id].
// The API reprices the stay and records payment adjustments according to insurance status.
export function ChangeBooking({
  booking,
  rooms: listedRooms,
  otherStays,
  sample = false,
  hotelId,
  bookedWindow,
  listingPhotos = [],
  listingDescription = "",
  listingType = "",
  listingOffers = [],
  listingGoodFor = [],
}: {
  booking: BookingToChange;
  /** The hotel's rooms; the booking can move to any of them */
  rooms: Room[];
  /** The guest's bookings at other hotels, which the new dates can't overlap */
  otherStays: OtherStay[];
  /** Dev-only sample booking: changes are shown, never saved */
  sample?: boolean;
  /** For looking up booked nights after the page's ~400-day window */
  hotelId?: string;
  bookedWindow?: BookedWindow;
  listingPhotos?: string[];
  listingDescription?: string;
  listingType?: string;
  listingOffers?: Offer[];
  listingGoodFor?: string[];
}) {
  const router = useRouter();
  // From the first load only: the refresh after a save mustn't swap the confirmation for the read-only view
  const [blocker] = useState(booking.blocker);
  // What's booked now; it becomes the saved booking after each change
  const [current, setCurrent] = useState<Stay>(() => ({
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    guests: booking.guests,
    children: booking.children,
    roomId: booking.roomId,
    total: booking.total,
  }));
  const [checkIn, setCheckIn] = useState(booking.checkIn);
  const [checkOut, setCheckOut] = useState(booking.checkOut);
  // Adults and children apart, since LiteAPI prices them apart
  const [adults, setAdults] = useState(booking.guests - booking.children);
  const [children, setChildren] = useState(booking.children);
  const guests = adults + children;
  const [roomId, setRoomId] = useState(booking.roomId);
  const [datesOpen, setDatesOpen] = useState(false);
  const [guestsOpen, setGuestsOpen] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [livePrices, setLivePrices] = useState<LivePrices | null>(null);
  // Every room the prices route listed, including ones LiteAPI offered for other guests after the page loaded
  const [addedRooms, setAddedRooms] = useState<Room[]>([]);
  const [pricingOff, setPricingOff] = useState(false);
  const request = useRef<AbortController | null>(null);
  const sampleTimer = useRef<number | undefined>(undefined);
  const cardRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const lastDone = useRef(done);

  const nights = nightsBetween(checkIn, checkOut);
  // The page priced the rooms for the booked dates and guests; anything else needs a fresh quote
  const initialKey = `${booking.checkIn}|${booking.checkOut}|${booking.guests - booking.children}|${booking.children}`;
  const priceKey = booking.livePrices && !pricingOff && nights > 0 && nights <= MAX_NIGHTS ? `${checkIn}|${checkOut}|${adults}|${children}` : null;
  const pricesPending = !!priceKey && priceKey !== initialKey && livePrices?.key !== priceKey;
  const sameGuests = guests === current.guests && children === current.children;
  const sameStay = checkIn === current.checkIn && checkOut === current.checkOut && sameGuests;
  const listed = [...listedRooms, ...addedRooms.filter((r) => !listedRooms.some((l) => l.id === r.id))];
  const priced =
    livePrices && livePrices.key === priceKey
      ? listed.map((r) => {
          const live = livePrices.byId[r.id];
          if (!live) return r;
          // The guest already holds this room for these dates, even if LiteAPI has sold out of it since
          return { ...r, ...live, soldOut: live.soldOut && !(sameStay && r.id === current.roomId) };
        })
      : listed;
  // Rooms other guests hold on the new dates show as unavailable (audit retest). Dates after the
  // page's ~400-day lookup are looked up for their exact nights. Those and a live quote's rooms both
  // count this booking's own nights again, so they come off every time.
  const { rows: extraNights, lookingUp } = useBookedNightsLookup(hotelId ?? "", bookedWindow, checkIn, checkOut, !!hotelId && !sample);
  const known = mergeBookedNights(priced, extraNights);
  const mine = withoutStay(known, booking.roomId, booking.checkIn, booking.checkOut);
  const rooms = markBookedRooms(mine, checkIn, checkOut);
  const room = rooms.find((r) => r.id === roomId) ?? rooms[0];
  // Empty on the server, like the stay page's calendar
  const today = useSyncExternalStore(noSubscribe, todayISO, () => "");
  // The same nights the stay page crosses out, with this booking's own nights left open
  const blockedOffsets = calendarBlockedOffsets(rooms, { adults, children }, otherStays, today, { moreRoomsMayAppear: booking.livePrices });
  const currentRoom = rooms.find((r) => r.id === current.roomId);
  const changed = checkIn !== current.checkIn || checkOut !== current.checkOut || !sameGuests || roomId !== current.roomId;
  // Any change is repriced at today's nightly price (the API does the same), so until something
  // changes the booked room shows what was actually booked
  const priceFor = (r: Room) => (!changed && r.id === current.roomId ? current.total : calculateTotalPrice(checkIn, checkOut, r.nightly));
  const total = room ? priceFor(room) : 0;
  const difference = Math.round((total - current.total) * 100) / 100;
  const maxGuests = Math.max(1, ...rooms.map((r) => r.sleeps));
  const backHref = sample ? `${PAGE_ROUTES.MY_BOOKINGS}?sample` : PAGE_ROUTES.MY_BOOKINGS;

  // Moving between the form and the saved view: bring the card into view and focus its heading
  useEffect(() => {
    if (lastDone.current === done) return;
    lastDone.current = done;
    cardRef.current?.scrollIntoView({ block: "nearest", behavior: isMotionReduced() ? "auto" : "smooth" });
    headingRef.current?.focus({ preventScroll: true });
  }, [done]);

  useEffect(
    () => () => {
      request.current?.abort();
      window.clearTimeout(sampleTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!priceKey || priceKey === initialKey || livePrices?.key === priceKey) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const query = new URLSearchParams({ checkIn, checkOut, adults: String(adults), children: String(children) });
      try {
        const res = await fetch(`/api/stays/${booking.hotelId}/prices?${query}`, { signal: controller.signal });
        if (!res.ok) throw new Error(`Room prices failed: ${res.status}`);
        const body = (await res.json()) as { configured?: boolean; rooms?: (Partial<Room> & { id: string })[] };
        if (controller.signal.aborted) return;
        setLivePrices({ key: priceKey, byId: Object.fromEntries((body.rooms ?? []).map(({ id, ...live }) => [id, live])) });
        const full = (body.rooms ?? []).filter((r): r is Room => Number.isFinite(r.nightly) && typeof r.sleeps === "number");
        setAddedRooms((had) => {
          const fresh = full.filter((r) => !had.some((h) => h.id === r.id));
          return fresh.length ? [...had, ...fresh] : had;
        });
        if (body.configured === false) setPricingOff(true);
      } catch {
        // Keep the prices shown and let Save through: the API reprices the change itself
        if (!controller.signal.aborted) setLivePrices({ key: priceKey, byId: {} });
      }
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [priceKey, initialKey, livePrices?.key, booking.hotelId, checkIn, checkOut, adults, children]);

  if (blocker || !room || !currentRoom) {
    return (
      <ReadOnlyBooking
        booking={booking}
        backHref={backHref}
        roomName={currentRoom?.name ?? null}
        reason={blocker ?? "This room isn’t listed anymore, so the booking can’t be changed online."}
        photos={listingPhotos}
        description={listingDescription}
        listingType={listingType}
        offers={listingOffers}
        goodFor={listingGoodFor}
        rooms={listedRooms}
        allowFavorite={!sample && Boolean(booking.hotelId)}
      />
    );
  }

  // The same rules the API checks, so problems show on the card before saving
  function problem(): { field: "dates" | "guests"; message: string } | null {
    // The guest's today; the API judges it the same way from the time_zone sent with the change
    const dates = datesProblem(checkIn, checkOut, todayInTimeZone(browserTimeZone()));
    if (dates) return { field: "dates", message: dates };
    const clash = findOverlap(otherStays, checkIn, checkOut);
    if (clash) return { field: "dates", message: overlapMessage(clash) };
    if (lookingUp) return { field: "dates", message: "Still checking which rooms are free on those dates. Try again in a moment." };
    const taken = roomProblem(room);
    if (taken) return { field: "guests", message: taken };
    if (guests > room.sleeps) return { field: "guests", message: `${room.name} sleeps up to ${room.sleeps}. Pick a bigger room or fewer guests.` };
    return null;
  }

  function fail(message: string, signIn = false) {
    setSaving(false);
    setErrors({ form: message, signIn });
  }

  function finish(saved: Stay) {
    setCurrent(saved);
    setSaving(false);
    setDone(true);
  }

  async function save() {
    if (saving || pricesPending) return;
    const found = problem();
    if (found) {
      setErrors({ [found.field]: found.message });
      if (found.field === "dates") setDatesOpen(true);
      return;
    }
    if (!changed) return;
    setErrors({});
    setDatesOpen(false);
    setSaving(true);
    const next = { checkIn, checkOut, guests, children, roomId, total };

    if (sample) {
      window.clearTimeout(sampleTimer.current);
      sampleTimer.current = window.setTimeout(() => finish(next), 700);
      return;
    }

    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const res = await fetch(`/api/reservations/${booking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        // Whichever of the card's identical rooms is free (this booking's own room first)
        body: JSON.stringify({ room_id: freeUnitId(room, checkIn, checkOut) ?? room.id, check_in: checkIn, check_out: checkOut, guests, children, time_zone: browserTimeZone() }),
        signal: controller.signal,
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; reservation?: { total_price?: number | string | null } | null };
      const error = body.error?.trim();
      if (res.status === 401) return fail("Your sign-in has ended. Sign in again to save your changes.", true);
      if (res.status === 409) return fail(`${error ?? "Those dates aren’t available."} Pick other dates.`);
      // The API's own wording ("Reservation for past dates…") reads oddly here
      if (res.status === 422) return fail(TOO_CLOSE_TO_CHANGE);
      if (!res.ok || !body.reservation) return fail(error || "We couldn’t save your changes. Try again.");

      const savedTotal = Number(body.reservation.total_price);
      // The saved total, in case the server priced it differently from the card
      finish({ ...next, total: body.reservation.total_price != null && Number.isFinite(savedTotal) ? savedTotal : total });
      // Clears Next's back/forward cache, which would otherwise bring back the old booking on Back
      router.refresh();
    } catch (err) {
      if (controller.signal.aborted) return;
      console.error("Saving the booking change failed", err);
      fail("We couldn’t reach LikeHome. Check your connection and try again.");
    }
  }

  function changeAgain() {
    setErrors({});
    setDone(false);
  }

  // A change can move check-in to today, after which the API refuses further changes
  const againBlocker = done ? changeBlocker({ status: "confirmed", checkIn: current.checkIn, checkOut: current.checkOut }, todayInTimeZone(browserTimeZone())) : null;
  const signInHref = `${PAGE_ROUTES.LOGIN}?next=${encodeURIComponent(`${PAGE_ROUTES.MY_BOOKINGS}/${booking.id}`)}`;
  const locked = done || saving;

  return (
    <>
      <BookingIntro booking={booking} backHref={backHref} />
      <PhotoGallery stayName={booking.hotelName} photos={listingPhotos.length ? listingPhotos : booking.photoUrl ? [booking.photoUrl] : []} />
      <BookingPropertyHeading booking={booking} listingType={listingType} allowFavorite={!sample && Boolean(booking.hotelId)} />
      {listingDescription.trim() && (
        <section className="mt-10 rounded-2xl border border-edge bg-surface p-6 sm:p-8">
          <h2 className="font-serif text-[32px] leading-10 text-ink">About this property</h2>
          <p className="mt-3 whitespace-pre-line leading-7 text-slate">{listingDescription}</p>
        </section>
      )}
      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_514px] lg:items-start">
        <fieldset id="rooms" disabled={locked} aria-describedby={done ? "rooms-locked" : undefined} className="min-w-0 scroll-mt-6">
          <legend className="text-[32px] font-bold leading-10 text-ink">
            <h2>Choose a room</h2>
          </legend>
          {done && (
            <p id="rooms-locked" className="mt-2 text-sm text-slate">
              Your room is saved. To change it again, choose Make another change.
            </p>
          )}
          <RoomOptions
            rooms={rooms}
            selectedId={roomId}
            onSelect={(id) => {
              setRoomId(id);
              setErrors(({ dates }) => ({ dates }));
            }}
            locked={locked}
            party={{ adults, children }}
            propertyAmenities={listingOffers.filter((offer) => !offer.someRooms).map((offer) => offer.label)}
            note={(r) =>
              [r.id === current.roomId && "Your room now", nights > 0 && `${money(priceFor(r))} for ${nightsLabel(nights)}`]
                .filter(Boolean)
                .join(" · ")
            }
          />
        </fieldset>

        <aside ref={cardRef} aria-label="Change your booking" className={`scroll-mt-6 rounded-2xl border border-edge bg-surface p-5 sm:p-6 lg:p-7 ${done ? "" : "lg:sticky lg:top-6"} ${datesOpen ? "z-[100]" : ""}`}>
          {!done ? (
            <div className="space-y-5">
              <h2 ref={headingRef} tabIndex={-1} className="text-[32px] font-bold leading-10 text-ink outline-none">
                Change your booking
              </h2>

              <div className="flex gap-4 rounded-control border border-blue/20 bg-blue/5 p-4">
                <HotelPhoto url={booking.photoUrl} className="aspect-square w-16" />
                <div className="min-w-0 text-sm text-slate">
                  <p className="text-base font-semibold leading-5 text-ink">Booked now</p>
                  <p className="mt-1">
                    {formatStayDates(current.checkIn, current.checkOut)} · {nightsLabel(nightsBetween(current.checkIn, current.checkOut))}
                  </p>
                  <p>
                    {currentRoom.name} · {partyLabel(current.guests, current.children)} · {money(current.total)}
                  </p>
                  {booking.hasInsurance && <p className="mt-1 font-medium text-blue-dark">Cancellation insurance included</p>}
                </div>
              </div>

              <DateRangePicker
                checkIn={checkIn}
                checkOut={checkOut}
                onChange={(a, b) => {
                  setCheckIn(a);
                  setCheckOut(b);
                  setErrors(({ guests: g }) => ({ guests: g }));
                }}
                blockedOffsets={blockedOffsets}
                blockedNote={BLOCKED_NOTE}
                open={datesOpen}
                onOpenChange={setDatesOpen}
                error={errors.dates}
              />

              <div className={guestsOpen ? "relative z-40" : "relative"}>
                <GuestsField
                  adults={adults}
                  childCount={children}
                  onChange={(nextAdults, nextChildren) => {
                    if (nextAdults + nextChildren > maxGuests) return;
                    setAdults(nextAdults);
                    setChildren(nextChildren);
                    setErrors(({ dates }) => ({ dates }));
                  }}
                  open={guestsOpen}
                  onOpenChange={setGuestsOpen}
                  sleeps={room.sleeps}
                  maxGuests={maxGuests}
                  error={errors.guests}
                />
              </div>

              <div className="flex items-center justify-between gap-3 text-base">
                <span className="text-slate">Room</span>
                <span className="min-w-0 font-semibold text-ink">{displayRoomName(room.name)}</span>
              </div>

              {!changed ? (
                <dl className="text-base">
                  <div className="flex justify-between font-bold text-ink">
                    <dt>Total</dt>
                    <dd>{money(current.total)}</dd>
                  </div>
                </dl>
              ) : nights > 0 ? (
                <dl className="space-y-2 text-base">
                  <div className="flex justify-between text-slate">
                    <dt>
                      {money(room.nightly)} × {nightsLabel(nights)}
                    </dt>
                    <dd className="text-ink">{money(total)}</dd>
                  </div>
                  {difference !== 0 && (
                    <div className="flex justify-between text-slate">
                      <dt>Was {money(current.total)}</dt>
                      <dd className="text-ink">{difference > 0 ? `+${money(difference)}` : `−${money(-difference)}`}</dd>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-edge pt-3 text-base font-bold text-ink">
                    <dt>New total</dt>
                    <dd>{money(total)}</dd>
                  </div>
                </dl>
              ) : (
                <p className="text-sm text-slate">Add your dates to see the new total.</p>
              )}

              <FormError message={errors.form} signInHref={errors.signIn ? signInHref : undefined} />

              {/* aria-disabled while saving (not disabled), so a focused button keeps focus */}
              <button type="button" onClick={save} disabled={!changed || pricesPending} aria-disabled={saving || undefined} className={`${buttonPrimary} w-full`}>
                {pricesPending ? (
                  "Updating prices…"
                ) : saving ? (
                  <>
                    <svg viewBox="0 0 24 24" className="h-5 w-5 animate-spin" fill="none" aria-hidden>
                      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
                      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                    </svg>
                    Saving…
                  </>
                ) : (
                  "Save changes"
                )}
              </button>
              <p className="text-center text-sm text-slate">
                {bookingChangePaymentNote({ changed, difference, hasInsurance: booking.hasInsurance === true, sample })}
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <h2 ref={headingRef} tabIndex={-1} className="text-[32px] font-bold leading-10 text-ink outline-none">
                  {sample ? "That was a sample booking." : "Your booking is updated."}
                </h2>
                <p className="mt-2 text-base text-slate">
                  {sample ? (
                    "Nothing was saved. Sign in to change your real bookings."
                  ) : (
                    <>
                      Booking <span className="font-semibold text-ink">{bookingCode(booking.id)}</span> now has these details.
                    </>
                  )}
                </p>
              </div>
              <StayDetails roomName={displayRoomName(room.name)} stay={current} />
              <Link href={backHref} className={`${buttonPrimary} w-full`}>
                Back to My Bookings
              </Link>
              {againBlocker ? (
                <p className="text-center text-sm text-slate">{againBlocker}</p>
              ) : (
                <button type="button" onClick={changeAgain} className={`${buttonSecondary} w-full`}>
                  Make another change
                </button>
              )}
            </div>
          )}
        </aside>
      </div>
      <IdealFor categories={listingGoodFor} className="mt-6" />
      {listingOffers.some((offer) => !offer.someRooms) && (
        <section className="mt-10 rounded-2xl border border-edge bg-surface p-6 sm:p-8">
          <h2 className="font-serif text-[32px] leading-10 text-ink">Amenities</h2>
          <StayOffers offers={listingOffers.filter((offer) => !offer.someRooms)} goodFor={[]} />
          <p className="mt-4 text-right text-xs text-slate sm:whitespace-nowrap">
            All amenities listed here are available property-wide. Room-specific amenities appear with each room.
          </p>
        </section>
      )}
    </>
  );
}

function BookingIntro({ booking, backHref }: { booking: BookingToChange; backHref: string }) {
  return (
    <>
      <Link href={backHref} className="group inline-flex items-center gap-1 text-base font-semibold text-blue hover:text-blue-dark">
        <span aria-hidden className="transition-transform duration-200 group-hover:-translate-x-1">
          ←
        </span>{" "}
        Back to My Bookings
      </Link>
      <p className="mt-6 text-sm font-semibold uppercase tracking-normal text-blue">Booking {bookingCode(booking.id)}</p>
    </>
  );
}

function BookingPropertyHeading({ booking, listingType = "", allowFavorite = false }: { booking: BookingToChange; listingType?: string; allowFavorite?: boolean }) {
  return (
    <div className="mt-6">
      <div className="flex items-start justify-between gap-4">
        <h1 className="min-w-0 flex-1 break-words text-balance font-serif text-[40px] leading-[48px] text-ink sm:text-[56px] sm:leading-[64px]">{bookingDisplayName(booking.hotelName)}</h1>
        {allowFavorite && <div className="shrink-0 pt-2"><SaveHotelButton hotelId={booking.hotelId} hotelName={booking.hotelName} /></div>}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-base text-slate">
        {booking.location && <p>{booking.location}</p>}
        {listingType && <p className="text-sm">Listing type: <span className="capitalize">{listingType}</span></p>}
      </div>
    </div>
  );
}

function ReadOnlyBooking({ booking, backHref, roomName, reason, photos, description, listingType, offers, goodFor, rooms, allowFavorite = false }: {
  booking: BookingToChange; backHref: string; roomName: string | null; reason: string;
  photos: string[]; description: string; listingType: string; offers: Offer[]; goodFor: string[]; rooms: Room[]; allowFavorite?: boolean;
}) {
  return (
    <>
      <BookingIntro booking={booking} backHref={backHref} />
      <PhotoGallery stayName={booking.hotelName} photos={photos.length ? photos : booking.photoUrl ? [booking.photoUrl] : []} />
      <BookingPropertyHeading booking={booking} listingType={listingType} allowFavorite={allowFavorite} />
      {description.trim() && (
        <section className="mt-10 rounded-2xl border border-edge bg-surface p-6 sm:p-8">
          <h2 className="font-serif text-[32px] leading-10 text-ink">About this property</h2>
          <p className="mt-3 whitespace-pre-line leading-7 text-slate">{description}</p>
        </section>
      )}
      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_514px] lg:items-start">
        <fieldset disabled className="min-w-0">
          <legend className="text-[32px] font-bold leading-10 text-ink">Choose a room</legend>
          {rooms.length > 0 ? (
            <RoomOptions
              rooms={rooms}
              selectedId={booking.roomId}
              onSelect={() => {}}
              locked
              party={{ adults: Math.max(1, booking.guests - booking.children), children: booking.children }}
              propertyAmenities={offers.filter((offer) => !offer.someRooms).map((offer) => offer.label)}
              note={() => ""}
            />
          ) : (
            <div className="mt-5 rounded-control border border-edge bg-surface p-5 text-slate">
              {roomName ? displayRoomName(roomName) : "Room information is unavailable."}
            </div>
          )}
        </fieldset>
      <section className="space-y-5 rounded-2xl border border-edge bg-surface p-5 sm:p-6 lg:p-7">
        <p role="status" className="flex gap-2 text-base text-ink">
          <svg viewBox="0 0 24 24" className="mt-1 h-4 w-4 shrink-0 text-blue" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5M12 7.5v.5" strokeLinecap="round" />
          </svg>
          {reason}
        </p>
        <StayDetails roomName={roomName ? displayRoomName(roomName) : null} stay={booking} />
        <Link href={backHref} className={`${buttonPrimary} w-full`}>
          Back to My Bookings
        </Link>
      </section>
      </div>
      <IdealFor categories={goodFor} className="mt-6" />
      {offers.some((offer) => !offer.someRooms) && (
        <section className="mt-10 rounded-2xl border border-edge bg-surface p-6 sm:p-8">
          <h2 className="font-serif text-[32px] leading-10 text-ink">Amenities</h2>
          <StayOffers offers={offers.filter((offer) => !offer.someRooms)} goodFor={[]} />
          <p className="mt-4 text-right text-xs text-slate sm:whitespace-nowrap">
            All amenities listed here are available property-wide. Room-specific amenities appear with each room.
          </p>
        </section>
      )}
    </>
  );
}

function StayDetails({ roomName, stay }: { roomName: string | null; stay: Stay }) {
  const rows = [
    roomName && ["Room", roomName],
    ["Check-in", formatDate(stay.checkIn)],
    ["Check-out", formatDate(stay.checkOut)],
    ["Guests", partyLabel(stay.guests, stay.children)],
    ["Total", money(stay.total)],
  ].filter(Boolean) as [string, string][];
  return (
    <dl className="space-y-3 border-y border-edge py-4 text-base">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4">
          <dt className="text-slate">{label}</dt>
          <dd className="text-right font-semibold text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
