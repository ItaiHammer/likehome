"use client";

import { guestLabel, money } from "@/lib/bookings";
import { roomOptionEligibility } from "@/lib/room-eligibility";
import { commonRoomAmenities, roomOnlyAmenities } from "@/lib/stay-filters";
import { displayAmenityLabel } from "@/app/search/types";
import type { Room } from "../../_data/stays";
import { displayRoomDetails, displayRoomOptions, displayRoomType } from "./roomDisplay";

// The room list as radio cards, shared by the stay page and the change-booking page.
// Keep it inside a <fieldset> with the legend; `locked` greys out every room but the selected one.
export function RoomOptions({
  rooms,
  selectedId,
  onSelect,
  locked = false,
  note,
  party,
  propertyAmenities = [],
}: {
  rooms: Room[];
  selectedId: string;
  onSelect: (id: string) => void;
  locked?: boolean;
  /** The small line under each room's details */
  note: (room: Room) => string;
  /** The guests the rooms were priced for: a room LiteAPI left out that can't hold them is too small, not sold out */
  party: { adults: number; children: number };
  /** Labels already shown in the property's Amenities section. */
  propertyAmenities?: readonly string[];
}) {
  // An amenity shared by every room belongs in the property Amenities section, not on every card.
  const propertyWideLabels = [...propertyAmenities, ...commonRoomAmenities(rooms.map((room) => room.tags))];

  return (
    <div className="mt-5 space-y-4">
      {/* Live prices can sell out any room, so the ones left to book always come first, cheapest first like the server's order */}
      {displayRoomOptions(rooms, selectedId).sort((a, b) => Number(!!a.soldOut) - Number(!!b.soldOut) || a.nightly - b.nightly).map((r) => {
        const { tooSmall, disabled: off } = roomOptionEligibility(r, party);
        const on = r.id === selectedId && !off;
        // Only amenities recorded for this room belong here. Hotel-wide amenities are shown separately.
        const amenities = roomOnlyAmenities(r.tags, propertyWideLabels);
        const line = tooSmall ? `Too small for ${guestLabel(party.adults, party.children)}` : off ? (r.bookedForDates ? "Booked for your dates" : "Sold out right now") : note(r);
        return (
          <label
            key={r.id}
            // Room options follow the sheet's field states: default, selected (focus look), disabled.
            // Keyboard focus always lands on the selected room, so it needs the outline on top.
            className={`grid w-full min-w-0 max-w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-control border p-4 transition sm:grid-cols-[minmax(0,1fr)_auto_7rem] sm:gap-4 sm:px-5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-blue ${
              off
                ? "cursor-not-allowed border-disabled bg-disabled"
                : on
                  ? `border-blue bg-surface ring-1 ring-blue ${locked ? "cursor-default" : "cursor-pointer"}`
                  : locked
                    ? "cursor-not-allowed border-edge bg-surface opacity-60"
                    : "cursor-pointer border-edge bg-surface hover:border-blue"
            }`}
          >
            <input type="radio" name="room" value={r.id} checked={on} disabled={off} onChange={() => onSelect(r.id)} className="sr-only" />
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <p className={`break-words text-base font-semibold leading-5 ${off ? "text-slate" : "text-ink"}`}>{displayRoomType(r.name)}</p>
              <p className="mt-1 break-words text-sm text-slate">
                {/* Bed details and capacity stay on this line; room-specific amenities have their own tags below. */}
                {(() => {
                  const bedDetails = r.bedSize
                    ? `${r.beds ?? 1} ${r.bedSize.toLowerCase()} bed${(r.beds ?? 1) === 1 ? "" : "s"}`
                    : r.description.split(" · ").find((part) => /\bbed(s)?\b/i.test(part)) ?? "";
                  const vendorDetails = displayRoomDetails(r.name);
                  // If the vendor has already named the bed, don't duplicate it.
                  const extraBed = vendorDetails && /\b(?:bed|king|queen|double|twin|full|bunk)\b/i.test(vendorDetails)
                    ? ""
                    : bedDetails;
                  return [vendorDetails, extraBed, `Sleeps ${r.sleeps}`].filter(Boolean).join(" · ");
                })()}
              </p>
              {amenities.length > 0 && (
                <ul aria-label={`Amenities in ${displayRoomType(r.name)}`} className="mt-2 flex flex-wrap gap-2">
                  {amenities.map((amenity) => (
                    <li key={amenity} className={`rounded-full border border-edge px-2.5 py-0.5 text-xs font-medium ${off ? "text-slate" : "text-blue"}`}>
                      {displayAmenityLabel(amenity)}
                    </li>
                  ))}
                </ul>
              )}
              {line && <p className="text-sm text-slate">{line}</p>}
              {/* LiteAPI quotes these for the whole stay, apart from the nightly price */}
              {!off && !!r.dueAtProperty && <p className="text-sm text-slate">Plus {money(r.dueAtProperty)} in hotel fees at the property</p>}
            </div>
            {/* A sold-out LiteAPI room has no live quote, and its stored price is only a sample */}
            {!(off && r.liteapiRoomId && !r.bookedForDates) && (
              <div className="min-w-0 text-right">
                <p className={`text-base font-semibold ${off ? "text-slate line-through" : "text-ink"}`}>{money(r.nightly)}</p>
                <p className="text-sm text-slate">per night</p>
              </div>
            )}
            <span
              aria-hidden
              className={`hidden h-[46px] w-28 shrink-0 items-center justify-center rounded-control text-base font-semibold sm:col-start-3 sm:inline-flex ${
                off ? "border border-edge text-slate" : on ? "bg-blue text-on-blue" : "border border-edge bg-surface text-ink"
              }`}
            >
              {tooSmall ? "Too small" : off ? (r.bookedForDates ? "Booked" : "Sold out") : on ? "Selected" : "Select"}
            </span>
          </label>
        );
      })}
    </div>
  );
}
