import type { Metadata } from "next";
import { getCurrentUser } from "@/utils/current-user";
import { getAccount } from "@/utils/accounts";
import { getHotelsByOwner } from "@/utils/hotels";
import { getHotelCustomers } from "@/utils/hotel-customers";
import { getViewer } from "@/utils/viewer";
import { PropertyDashboardShell } from "../_components/PropertyDashboardShell";
import { OwnerAccountClient } from "./OwnerAccountClient";

export const metadata: Metadata = { title: "Account — LikeHome" };

export default async function OwnerAccountPage() {
  const user = await getCurrentUser();
  const [accountRes, viewer] = user
    ? await Promise.all([getAccount(user.id), getViewer()])
    : [null, null];

  const isBusiness =
    Boolean(user) &&
    !accountRes?.error &&
    accountRes?.data?.account_type === "business";

  const [hotelsRes, customersRes] =
    isBusiness && user
      ? await Promise.all([getHotelsByOwner(user.id), getHotelCustomers()])
      : [{ data: null, error: null }, { ok: false as const, reason: "failed" as const }];

  const fullName =
    typeof accountRes?.data?.full_name === "string" && accountRes.data.full_name.trim()
      ? accountRes.data.full_name.trim()
      : "";

  const accountEmail =
    typeof accountRes?.data?.email === "string" && accountRes.data.email.trim()
      ? accountRes.data.email.trim()
      : viewer?.email ?? null;

  const listingsCount = hotelsRes.data ? hotelsRes.data.length : 0;
  const summary = customersRes.ok ? customersRes.data.summary : null;
  const loadFailed = isBusiness && (Boolean(hotelsRes.error) || !customersRes.ok);

  return (
    <PropertyDashboardShell
      title="Account"
      description="Manage your owner profile and review your portfolio activity."
      active="account"
    >
      <OwnerAccountClient
        key={user?.id ?? "anon"}
        initialFullName={fullName}
        email={accountEmail}
        listingsCount={listingsCount}
        summary={summary}
        loadFailed={loadFailed}
        isDevelopment={process.env.NODE_ENV === "development"}
      />
    </PropertyDashboardShell>
  );
}
