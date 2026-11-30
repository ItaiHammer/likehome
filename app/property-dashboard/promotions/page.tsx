import type { Metadata } from "next";
import { getCurrentUser } from "@/utils/current-user";
import { getAccount } from "@/utils/accounts";
import { getMyListings } from "@/utils/listings";
import { toPromotionProperties, type PromotionPropertyOption } from "@/lib/promotions";
import { PropertyDashboardShell } from "../_components/PropertyDashboardShell";
import { PromotionsClient } from "./PromotionsClient";

export const metadata: Metadata = { title: "Promotions — LikeHome" };

export default async function PromotionsPage() {
  const user = await getCurrentUser();
  const account = user ? await getAccount(user.id) : null;
  const isBusiness =
    Boolean(user) &&
    !account?.error &&
    account?.data?.account_type === "business";

  let properties: PromotionPropertyOption[] = [];
  let listingsError = false;

  if (isBusiness && user) {
    try {
      const result = await getMyListings(user.id);
      if (result.error || !result.data) {
        listingsError = true;
      } else {
        properties = toPromotionProperties(result.data);
      }
    } catch (error) {
      console.error("PromotionsPage getMyListings failed:", error);
      listingsError = true;
    }
  }

  return (
    <PropertyDashboardShell
      title="Promotions"
      description="Send room-opening offers and property updates to guests who booked your stays."
      active="promotions"
    >
      <PromotionsClient
        key={user?.id ?? "anon"}
        ownerId={user?.id ?? ""}
        initialProperties={properties}
        listingsError={listingsError}
        isDevelopment={process.env.NODE_ENV === "development"}
      />
    </PropertyDashboardShell>
  );
}
