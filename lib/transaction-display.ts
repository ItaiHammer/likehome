// The booking-history RPC returns transaction_id, not id. Keep this pure so
// transaction types and their user-facing labels can be regression-tested.
import { money } from "./bookings.ts";

export type TransactionHistoryRow = {
  transaction_id: string;
  amount: number | string;
  transaction_type: string;
  status: string;
  created_at: string;
};

export function toAccountTransaction(row: TransactionHistoryRow) {
  const credit = row.transaction_type === "credit";
  const legacyRefund = row.transaction_type === "refund";
  const title =
    row.transaction_type === "charge"
      ? "Booking payment"
      : row.transaction_type === "insurance"
        ? "Cancellation insurance"
        : credit
          ? "Refund as points"
          : legacyRefund
            ? "Refund"
            : row.transaction_type;
  const status = row.status === "completed"
    ? credit
      ? "Credited as points"
      : legacyRefund
        ? "Refunded"
        : "Paid"
    : row.status;
  return {
    id: row.transaction_id,
    title,
    subtitle: `${money(Number(row.amount))} · ${row.created_at.slice(0, 10)}`,
    status,
    image: null,
  };
}
