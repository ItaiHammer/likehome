import type { HotelCustomer, HotelBooking } from "@/lib/hotel-customers";

export function customerFromBookings(customer: HotelCustomer, bookings: HotelBooking[]): HotelCustomer {
    const stays = bookings.filter((b) => b.stage === "past" || b.stage === "in-stay");

    const upcoming = bookings.filter((b) => b.stage === "upcoming");
    const stayDates = stays.map((b) => b.checkIn).sort();
    const upcomingDates = upcoming.map((b) => b.checkIn).sort();
    const total = bookings.reduce((sum, b) => sum + b.amountPaid - b.amountRefunded, 0);

    return {
        ...customer,
        bookings: bookings.length,
        cancelled: bookings.filter((b) => b.stage === "cancelled").length,
        upcoming: upcoming.length,
        nightsStayed: stays.reduce((sum, b) => sum + b.nights, 0),
        totalSpent: Math.round(total * 100) / 100,
        firstStay: stayDates[0] ?? null,
        lastStay: stayDates[stayDates.length - 1] ?? null,
        nextStay: upcomingDates[0] ?? null,
        isRepeat: bookings.filter((b) => b.stage !== "cancelled").length >= 2,
        listings: [...new Set(bookings.map((b) => b.hotelName))].sort(),
    };
}
