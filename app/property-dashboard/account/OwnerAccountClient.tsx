"use client";

import { useState } from "react";
import { Button, Card, Field, FormError } from "@/app/_components/ui";
import { Toast, useToast } from "@/app/_components/Toast";
import { SoonButton } from "@/app/MyBookings/_components/SoonButton";
import { PAGE_ROUTES } from "@/constants/routes";
import { initials } from "@/lib/bookings";
import type { OwnerSummary } from "@/lib/hotel-customers";
import { buildOwnerPortfolioStats, MAX_OWNER_NAME, validateOwnerName } from "@/lib/owner-account";
import { updateOwnerProfile } from "./actions";
import { SAMPLE_OWNER_ACCOUNT } from "./mock-data";

interface OwnerAccountClientProps {
  initialFullName: string;
  email: string | null;
  listingsCount: number;
  summary: OwnerSummary | null;
  loadFailed: boolean;
  isDevelopment: boolean;
}

export function OwnerAccountClient({
  initialFullName,
  email,
  listingsCount,
  summary,
  loadFailed,
  isDevelopment,
}: OwnerAccountClientProps) {
  const [preview, setPreview] = useState(false);
  const [fullName, setFullName] = useState(initialFullName);
  const [previewName, setPreviewName] = useState(SAMPLE_OWNER_ACCOUNT.fullName);
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState(initialFullName);
  const [nameError, setNameError] = useState("");
  const [signedOut, setSignedOut] = useState(false);
  const [saving, setSaving] = useState(false);
  const { toast, messageKey, show, dismiss } = useToast(4500);

  const activeName = preview ? previewName : fullName;
  const activeEmail = preview ? SAMPLE_OWNER_ACCOUNT.email : email;
  const activeListingsCount = preview ? SAMPLE_OWNER_ACCOUNT.listingsCount : listingsCount;
  const activeSummary = preview ? SAMPLE_OWNER_ACCOUNT.summary : summary;
  const stats = buildOwnerPortfolioStats(activeListingsCount, activeSummary);

  function togglePreview() {
    const next = !preview;
    setPreview(next);
    setIsEditingName(false);
    setNameError("");
    setSignedOut(false);
    setDraftName(next ? SAMPLE_OWNER_ACCOUNT.fullName : fullName);
  }

  function startEdit() {
    setDraftName(activeName);
    setNameError("");
    setSignedOut(false);
    setIsEditingName(true);
  }

  function cancelEdit() {
    setDraftName(activeName);
    setNameError("");
    setSignedOut(false);
    setIsEditingName(false);
  }

  async function handleSaveName(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;

    const valid = validateOwnerName(draftName);
    if (!valid.ok) {
      setNameError(valid.error);
      return;
    }

    if (preview) {
      setPreviewName(valid.fullName);
      setDraftName(valid.fullName);
      setNameError("");
      setIsEditingName(false);
      show({
        title: "Sample preview updated",
        body: "Changes in sample mode are local only and not saved.",
      });
      return;
    }

    setSaving(true);
    setNameError("");
    setSignedOut(false);

    try {
      const result = await updateOwnerProfile(valid.fullName);
      if (result.status === "saved") {
        setFullName(result.fullName);
        setDraftName(result.fullName);
        setIsEditingName(false);
        show({ title: "Account name updated", body: "Your header and property sidebar now show the new name." });
      } else if (result.status === "unchanged") {
        setDraftName(result.fullName);
        setIsEditingName(false);
        show({ title: "No changes to save", body: "Your account name is already up to date." });
      } else if (result.status === "signedOut") {
        setSignedOut(true);
        setNameError("Your session expired. Sign in again to save changes.");
      } else if (result.status === "forbidden") {
        setNameError("Only business accounts can update owner details.");
      } else {
        setNameError(result.error);
      }
    } catch {
      setNameError("We couldn’t reach LikeHome. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 font-sans">
      {isDevelopment && (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" size="sm" onClick={togglePreview}>
            {preview ? "Return to live data" : "Preview sample data"}
          </Button>
          {preview && (
            <span className="text-xs text-slate">
              SAMPLE DATA — local preview only (not saved)
            </span>
          )}
        </div>
      )}

      {!preview && loadFailed && (
        <p
          role="alert"
          className="rounded-lg border border-danger/40 bg-surface px-4 py-3 text-sm text-danger"
        >
          Some portfolio totals couldn&apos;t be loaded right now. Try refreshing the page.
        </p>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <Card as="section" className="flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div>
              <h2 className="font-serif text-[26px] leading-8 text-ink">Account details</h2>
              <p className="mt-1 text-sm text-slate">
                Your owner profile and connected sign-in information.
              </p>
            </div>

            <div className="flex items-center gap-3.5">
              <span
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-edge bg-paper text-sm font-semibold text-blue-dark"
              >
                {initials(activeName || null, activeEmail)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-ink">
                  {activeName || "Property owner"}
                </p>
                <p className="text-sm text-slate">
                  Property owner · {activeListingsCount} {activeListingsCount === 1 ? "listing" : "listings"}
                </p>
              </div>
            </div>

            <dl className="space-y-3 border-t border-edge pt-4 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.06em] text-slate">
                  Email address
                </dt>
                <dd className="mt-0.5 break-all font-medium text-ink">
                  {activeEmail ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.06em] text-slate">
                  Sign-in method
                </dt>
                <dd className="mt-0.5 text-slate">
                  Connected OAuth provider — sign-in credentials are managed by your provider.
                </dd>
              </div>
            </dl>
          </div>

          <div className="border-t border-edge pt-4">
            {isEditingName ? (
              <form onSubmit={handleSaveName} className="space-y-3">
                <Field
                  id="owner-full-name"
                  label="Display name"
                  value={draftName}
                  maxLength={MAX_OWNER_NAME}
                  error={nameError || undefined}
                  hint={`Up to ${MAX_OWNER_NAME} characters. Shown in your header and owner sidebar.`}
                  onChange={(event) => {
                    setDraftName(event.target.value);
                    if (nameError) setNameError("");
                  }}
                />
                {signedOut && (
                  <FormError
                    message="Sign in again to save your display name."
                    signInHref={`${PAGE_ROUTES.LOGIN}?next=${encodeURIComponent(PAGE_ROUTES.OWNER_ACCOUNT)}`}
                  />
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="submit" size="sm" loading={saving}>
                    Save name
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={cancelEdit} disabled={saving}>
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <Button type="button" variant="secondary" size="sm" onClick={startEdit}>
                Edit display name
              </Button>
            )}
          </div>
        </Card>

        <Card as="section" className="flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div>
              <h2 className="font-serif text-[26px] leading-8 text-ink">Portfolio overview</h2>
              <p className="mt-1 text-sm text-slate">
                Live reservation and payout totals across your properties.
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-4 border-t border-edge pt-4">
              {stats.map((stat) => (
                <div key={stat.label}>
                  <dt className="text-xs font-semibold uppercase tracking-[0.06em] text-slate">
                    {stat.label}
                  </dt>
                  <dd className="mt-1 font-serif text-2xl text-ink">{stat.value}</dd>
                  <dd className="mt-0.5 text-xs text-slate">{stat.detail}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-edge pt-4">
            <Button variant="secondary" size="sm" href={PAGE_ROUTES.LISTINGS}>
              Manage listings
            </Button>
            <Button variant="secondary" size="sm" href={PAGE_ROUTES.OWNER_CUSTOMERS}>
              View customer history
            </Button>
          </div>
        </Card>
      </div>

      <Card as="section" className="space-y-4">
        <div>
          <h2 className="font-serif text-[26px] leading-8 text-ink">Payouts &amp; guest communications</h2>
          <p className="mt-1 text-sm text-slate">
            Guest charges and refunds are recorded per reservation and summarized in Customer history. Direct bank payout routing and custom alert rules are not yet enabled.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 border-t border-edge pt-4">
          <SoonButton variant="secondary">Payout settings</SoonButton>
          <SoonButton variant="secondary">Notification rules</SoonButton>
          <Button variant="secondary" size="sm" href={PAGE_ROUTES.OWNER_MESSAGES}>
            Reservation messages
          </Button>
          <Button variant="secondary" size="sm" href={PAGE_ROUTES.OWNER_PROMOTIONS}>
            Promotions
          </Button>
        </div>
      </Card>

      <Toast toast={toast} onDismiss={dismiss} messageKey={messageKey} />
    </div>
  );
}
