import { bookingDisplayName } from "./bookingDisplayName";
import { Tag } from "@/app/_components/ui";
import { formatStayDates, type Booking } from "@/lib/bookings";
import { RebookButton } from "./RebookButton";

export function PastBooking({ booking, sample = false }: { booking: Booking; sample?: boolean }) {
  const cancelled = booking.status === "cancelled";

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border border-edge bg-surface px-5 py-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="min-w-0 break-words font-semibold text-ink">
            {bookingDisplayName(booking.hotelName)}
          </h3>
          {cancelled && <Tag>Cancelled</Tag>}
          {booking.hasInsurance && <Tag tone="blue">Cancellation insurance</Tag>}
        </div>
        <p className="mt-0.5 text-sm text-slate">
          {[booking.city, formatStayDates(booking.checkIn, booking.checkOut)]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>

      <div className="flex items-center gap-3">
      {!cancelled && !booking.unlisted && (
        <RebookButton
          hotelId={booking.hotelId}
          hotelName={booking.hotelName}
          sample={sample}
        />
      )}
      </div>
    </li>
  );
}