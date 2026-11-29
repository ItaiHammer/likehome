"use server";

import { revalidatePath } from "next/cache";
import { getAccount, updateAccount } from "@/utils/accounts";
import { getUserId } from "@/utils/user";
import { normalizeOwnerName, validateOwnerName } from "@/lib/owner-account";

export type UpdateOwnerProfileResult =
  | { status: "saved"; fullName: string }
  | { status: "unchanged"; fullName: string }
  | { status: "signedOut" }
  | { status: "forbidden" }
  | { status: "invalid"; error: string }
  | { status: "failed"; error: string };

const LOAD_ERROR = "We couldn’t load your account. Try again.";
const SAVE_ERROR = "We couldn’t save your account name. Try again.";

export async function updateOwnerProfile(rawName: unknown): Promise<UpdateOwnerProfileResult> {
  const { userId } = await getUserId();
  if (!userId) return { status: "signedOut" };

  const { data: account, error: readErr } = await getAccount(userId);
  if (readErr || !account) {
    if (readErr) console.error("updateOwnerProfile account read failed:", readErr);
    return { status: "failed", error: LOAD_ERROR };
  }

  if (account.account_type !== "business") {
    return { status: "forbidden" };
  }

  const valid = validateOwnerName(rawName);
  if (!valid.ok) {
    return { status: "invalid", error: valid.error };
  }

  const currentName = normalizeOwnerName(typeof account.full_name === "string" ? account.full_name : "");
  if (currentName === valid.fullName) {
    return { status: "unchanged", fullName: valid.fullName };
  }

  const { data: updated, error: updateErr } = await updateAccount(userId, { full_name: valid.fullName });
  if (updateErr || !updated || updated.length === 0) {
    console.error("updateOwnerProfile update failed:", updateErr);
    return { status: "failed", error: SAVE_ERROR };
  }

  revalidatePath("/", "layout");
  return { status: "saved", fullName: valid.fullName };
}
