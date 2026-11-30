import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { bookingChangePaymentNote } from '../lib/bookings.ts'

const source = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')

test('normal booking history preserves the RPC insurance flag for the reservation list', () => {
  assert.match(source('utils/history.ts'), /hasInsurance:\s*row\.has_insurance === true/)
  assert.match(source('app/MyBookings/_components/UpcomingBooking.tsx'), /booking\.hasInsurance/)
  assert.match(source('app/MyBookings/_components/PastBooking.tsx'), /booking\.hasInsurance/)
})

test('booking details and confirmation use the saved insurance flag', () => {
  assert.match(source('app/MyBookings/[id]/booking.ts'), /hasInsurance:\s*r\.has_insurance === true/)
  assert.match(source('app/MyBookings/[id]/ChangeBooking.tsx'), /booking\.hasInsurance/)
  assert.match(source('app/MyBookings/[id]/confirmed/page.tsx'), /booking\.hasInsurance/)
  assert.match(source('app/MyBookings/sampleBookings.ts'), /hasInsurance: b\.hasInsurance === true/)
})

test('change-booking copy reflects charge and insured vs uninsured reduction behavior', () => {
  const note = (difference, hasInsurance = false, sample = false) =>
    bookingChangePaymentNote({ changed: true, difference, hasInsurance, sample })
  assert.match(note(25), /charged/)
  assert.match(note(-25, true), /reward points/)
  assert.match(note(-25, false), /won’t generate a refund/)
  assert.match(note(0), /stays the same/)
  assert.match(note(-25, true, true), /No payment or points/)
  assert.match(bookingChangePaymentNote({ changed: false, difference: 0, hasInsurance: false }), /Change your dates/)
})
