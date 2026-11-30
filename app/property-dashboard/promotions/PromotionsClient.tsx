"use client";

import { useEffect, useId, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog, type ConfirmRequest } from "@/app/_components/ConfirmDialog";
import { onAccountChange } from "@/app/_components/accountChange";
import { todayISO } from "@/app/_components/dates";
import { Toast, useToast } from "@/app/_components/Toast";
import { Button, Card, Chip, Field, FormError, Select, Tabs, Tag, TextArea } from "@/app/_components/ui";
import { API_ROUTES, PAGE_ROUTES } from "@/constants/routes";
import { money } from "@/lib/bookings";
import type { HotelCustomer } from "@/lib/hotel-customers";
import {
  computeDiscountedRate,
  DISCOUNT_OPTIONS,
  formatPromotionAnnouncement,
  groupSentAnnouncements,
  MAX_CAMPAIGN_NAME,
  MAX_PROMOTION_MESSAGE,
  MAX_PROMOTION_SUBJECT,
  PROMOTION_CATEGORIES,
  PROMOTION_DRAFTS_KEY,
  readPromotionDrafts,
  resolveAudienceRecipients,
  serializePromotionDrafts,
  validatePromotionInput,
  type PromotionAudience,
  type PromotionCategory,
  type PromotionDraft,
  type PromotionPropertyOption,
} from "@/lib/promotions";
import type { HotelRecipient, Message } from "@/types/messages";
import { PropertyPicker } from "../_components/PropertyPicker";
import {
  SAMPLE_CUSTOMERS_BY_HOTEL,
  SAMPLE_DRAFTS,
  SAMPLE_PROMOTION_PROPERTIES,
  SAMPLE_RECIPIENTS_BY_HOTEL,
  SAMPLE_SENT_MESSAGES,
} from "./mock-data";

interface PromotionsClientProps {
  ownerId: string;
  initialProperties: PromotionPropertyOption[];
  listingsError: boolean;
  isDevelopment: boolean;
}

const noSubscribe = () => () => {};
const EMPTY_DRAFTS: PromotionDraft[] = [];
const draftListeners = new Set<() => void>();
let cachedDraftSnapshot: { ownerId: string; raw: string | null; drafts: PromotionDraft[] } = {
  ownerId: "",
  raw: null,
  drafts: EMPTY_DRAFTS,
};

function subscribeDrafts(listener: () => void): () => void {
  draftListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === PROMOTION_DRAFTS_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    draftListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getDraftsSnapshot(ownerId: string): PromotionDraft[] {
  if (!ownerId || typeof window === "undefined") return EMPTY_DRAFTS;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(PROMOTION_DRAFTS_KEY);
  } catch {
    return EMPTY_DRAFTS;
  }
  if (cachedDraftSnapshot.ownerId === ownerId && cachedDraftSnapshot.raw === raw) {
    return cachedDraftSnapshot.drafts;
  }
  const drafts = readPromotionDrafts(raw, ownerId);
  cachedDraftSnapshot = { ownerId, raw, drafts };
  return drafts;
}

function writeOwnerDrafts(ownerId: string, drafts: PromotionDraft[]): boolean {
  if (!ownerId || typeof window === "undefined") return false;
  try {
    const serialized = serializePromotionDrafts(ownerId, drafts);
    window.localStorage.setItem(PROMOTION_DRAFTS_KEY, serialized);
    cachedDraftSnapshot = { ownerId, raw: serialized, drafts };
    for (const listener of draftListeners) listener();
    return true;
  } catch {
    return false;
  }
}

export function PromotionsClient({
  ownerId,
  initialProperties,
  listingsError,
  isDevelopment,
}: PromotionsClientProps) {
  const router = useRouter();
  const { toast, messageKey, show, dismiss } = useToast(4500);

  const [preview, setPreview] = useState(false);
  const [tab, setTab] = useState<"create" | "campaigns">("create");
  const [sampleDrafts, setSampleDrafts] = useState<PromotionDraft[]>(SAMPLE_DRAFTS);
  const [sampleSentMessages, setSampleSentMessages] = useState<Message[]>(SAMPLE_SENT_MESSAGES);

  const [propertyId, setPropertyId] = useState(initialProperties[0]?.id ?? "");
  const [roomId, setRoomId] = useState(initialProperties[0]?.rooms[0]?.id ?? "");
  const [category, setCategory] = useState<PromotionCategory>("Room openings");
  const [audience, setAudience] = useState<PromotionAudience>("all_guests");
  const [campaignName, setCampaignName] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [discountPercent, setDiscountPercent] = useState<number>(10);
  const [firstEligibleNight, setFirstEligibleNight] = useState("");
  const [lastEligibleNight, setLastEligibleNight] = useState("");
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const [sending, setSending] = useState(false);

  const [recipientsByHotel, setRecipientsByHotel] = useState<Record<string, HotelRecipient[]>>({});
  const [customersByHotel, setCustomersByHotel] = useState<Record<string, HotelCustomer[]>>({});
  const [sentByHotel, setSentByHotel] = useState<Record<string, Message[]>>({});
  const [hotelDataStatus, setHotelDataStatus] = useState<{
    loading: boolean;
    audienceError: string;
    sentError: string;
  }>({ loading: false, audienceError: "", sentError: "" });
  const [reloadTick, setReloadTick] = useState(0);

  const liveDrafts = useSyncExternalStore(
    subscribeDrafts,
    () => getDraftsSnapshot(ownerId),
    () => EMPTY_DRAFTS,
  );
  const drafts = preview ? sampleDrafts : liveDrafts;

  const properties = preview ? SAMPLE_PROMOTION_PROPERTIES : initialProperties;
  const selectedProperty =
    properties.find((p) => p.id === propertyId) ?? properties[0] ?? null;
  const selectedRoom =
    selectedProperty?.rooms.find((r) => r.id === roomId) ??
    selectedProperty?.rooms[0] ??
    null;

  const activeHotelId = selectedProperty?.id ?? "";
  const activeRecipients = useMemo(
    () =>
      preview
        ? SAMPLE_RECIPIENTS_BY_HOTEL[activeHotelId] ?? []
        : recipientsByHotel[activeHotelId] ?? [],
    [preview, activeHotelId, recipientsByHotel],
  );
  const activeCustomers = useMemo(
    () =>
      preview
        ? SAMPLE_CUSTOMERS_BY_HOTEL[activeHotelId] ?? []
        : customersByHotel[activeHotelId] ?? [],
    [preview, activeHotelId, customersByHotel],
  );

  const allRecipients = useMemo(
    () => resolveAudienceRecipients(activeRecipients, activeCustomers, "all_guests"),
    [activeRecipients, activeCustomers],
  );
  const repeatRecipients = useMemo(
    () => resolveAudienceRecipients(activeRecipients, activeCustomers, "repeat_guests"),
    [activeRecipients, activeCustomers],
  );
  const eligibleRecipients = audience === "repeat_guests" ? repeatRecipients : allRecipients;

  const propertyNames = useMemo(
    () => new Map(properties.map((p) => [p.id, p.name])),
    [properties],
  );

  const sentGroups = useMemo(() => {
    const msgs = preview
      ? sampleSentMessages.filter((m) => m.hotel_id === activeHotelId)
      : sentByHotel[activeHotelId] ?? [];
    return groupSentAnnouncements(msgs, propertyNames);
  }, [preview, sampleSentMessages, sentByHotel, activeHotelId, propertyNames]);

  useEffect(() => {
    return onAccountChange((nextId) => {
      if (nextId !== ownerId) {
        setRecipientsByHotel({});
        setCustomersByHotel({});
        setSentByHotel({});
        setEditingDraftId(null);
        setFieldErrors({});
      }
    });
  }, [ownerId]);

  useEffect(() => {
    if (preview || !activeHotelId) return;
    const controller = new AbortController();

    async function loadHotelData() {
      setHotelDataStatus({ loading: true, audienceError: "", sentError: "" });
      const encoded = encodeURIComponent(activeHotelId);

      const [recRes, custRes, msgRes] = await Promise.allSettled([
        fetch(`${API_ROUTES.MESSAGES_RECIPIENTS}?hotel_id=${encoded}`, {
          cache: "no-store",
          signal: controller.signal,
        }),
        fetch(`${API_ROUTES.LISTINGS_CUSTOMERS}?hotel=${encoded}`, {
          cache: "no-store",
          signal: controller.signal,
        }),
        fetch(`${API_ROUTES.MESSAGES}?hotel_id=${encoded}`, {
          cache: "no-store",
          signal: controller.signal,
        }),
      ]);

      if (controller.signal.aborted) return;

      let audienceError = "";
      let sentError = "";

      const [recJson, custJson, msgJson] = await Promise.all([
        recRes.status === "fulfilled" && recRes.value.ok
          ? recRes.value.json().catch(() => null)
          : Promise.resolve(null),
        custRes.status === "fulfilled" && custRes.value.ok
          ? custRes.value.json().catch(() => null)
          : Promise.resolve(null),
        msgRes.status === "fulfilled" && msgRes.value.ok
          ? msgRes.value.json().catch(() => null)
          : Promise.resolve(null),
      ]);

      if (controller.signal.aborted) return;

      if (recRes.status === "fulfilled" && recRes.value.ok) {
        const list = Array.isArray(recJson?.data) ? (recJson.data as HotelRecipient[]) : [];
        setRecipientsByHotel((prev) => ({ ...prev, [activeHotelId]: list }));
      } else {
        audienceError = "Couldn’t load eligible past guests for this property.";
      }

      if (custRes.status === "fulfilled" && custRes.value.ok) {
        const list = Array.isArray(custJson?.customers) ? (custJson.customers as HotelCustomer[]) : [];
        setCustomersByHotel((prev) => ({ ...prev, [activeHotelId]: list }));
      } else if (!audienceError) {
        audienceError = "Couldn’t load repeat-guest totals for this property.";
      }

      if (msgRes.status === "fulfilled" && msgRes.value.ok) {
        const list = Array.isArray(msgJson?.data) ? (msgJson.data as Message[]) : [];
        setSentByHotel((prev) => ({ ...prev, [activeHotelId]: list }));
      } else {
        sentError = "Couldn’t load previously sent announcements.";
      }

      setHotelDataStatus({ loading: false, audienceError, sentError });
    }

    void loadHotelData();
    return () => controller.abort();
  }, [preview, activeHotelId, reloadTick]);

  const categoryGroupId = useId();
  const today = useSyncExternalStore(noSubscribe, todayISO, () => "");
  const discountedRate = selectedRoom
    ? computeDiscountedRate(selectedRoom.nightlyRateDollars, discountPercent)
    : 0;
  const formattedPreview = formatPromotionAnnouncement({
    category,
    propertyName: selectedProperty?.name ?? "Your property",
    message: message.trim() || "Write your announcement message to preview how it appears in a guest’s inbox.",
    discountPercent,
    room: selectedRoom,
    firstEligibleNight,
    lastEligibleNight,
  });

  function clearError(field: string) {
    if (!fieldErrors[field]) return;
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function resetComposer(nextPropertyId = selectedProperty?.id ?? initialProperties[0]?.id ?? "") {
    const prop = properties.find((p) => p.id === nextPropertyId) ?? properties[0] ?? null;
    setEditingDraftId(null);
    setPropertyId(prop?.id ?? "");
    setRoomId(prop?.rooms[0]?.id ?? "");
    setCategory("Room openings");
    setAudience("all_guests");
    setCampaignName("");
    setSubject("");
    setMessage("");
    setDiscountPercent(10);
    setFirstEligibleNight("");
    setLastEligibleNight("");
    setFieldErrors({});
  }

  function togglePreview() {
    const next = !preview;
    setPreview(next);
    setTab("create");
    setFieldErrors({});
    setEditingDraftId(null);
    if (next) {
      const first = SAMPLE_PROMOTION_PROPERTIES[0];
      setPropertyId(first.id);
      setRoomId(first.rooms[0]?.id ?? "");
      setCategory("Room openings");
      setAudience("all_guests");
      setCampaignName("Coastal weekend openings");
      setSubject("Coastal king rooms opened up at Harbor House");
      setMessage(
        "A few Coastal king rooms recently opened up in Monterey. Message us anytime if you would like to plan another weekend stay.",
      );
      setDiscountPercent(10);
      setFirstEligibleNight("2026-12-06");
      setLastEligibleNight("2026-12-09");
    } else {
      const first = initialProperties[0] ?? null;
      setPropertyId(first?.id ?? "");
      setRoomId(first?.rooms[0]?.id ?? "");
      setCategory("Room openings");
      setAudience("all_guests");
      setCampaignName("");
      setSubject("");
      setMessage("");
      setDiscountPercent(10);
      setFirstEligibleNight("");
      setLastEligibleNight("");
      setReloadTick((n) => n + 1);
    }
  }

  function handlePropertyChange(nextId: string) {
    const nextProp = properties.find((p) => p.id === nextId) ?? null;
    setPropertyId(nextId);
    setRoomId(nextProp?.rooms[0]?.id ?? "");
    clearError("room");
  }

  function handleSaveDraft() {
    if (!selectedProperty) return;
    const errors = validatePromotionInput(
      {
        category,
        campaignName,
        subject,
        message,
        discountPercent,
        firstEligibleNight,
        lastEligibleNight,
        hasRoom: Boolean(selectedRoom),
      },
      today || todayISO(),
    );
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      show({ title: "Check the form fields", body: Object.values(errors)[0], tone: "error" });
      return;
    }

    const entry: PromotionDraft = {
      id: editingDraftId ?? `draft_${Date.now()}`,
      propertyId: selectedProperty.id,
      roomId: selectedRoom?.id ?? "",
      category,
      audience,
      campaignName: campaignName.trim(),
      subject: subject.trim(),
      message: message.trim(),
      discountPercent,
      firstEligibleNight: category === "Hotel news" ? "" : firstEligibleNight,
      lastEligibleNight: category === "Hotel news" ? "" : lastEligibleNight,
      updatedAt: new Date().toISOString(),
    };

    const nextDrafts = editingDraftId
      ? drafts.map((d) => (d.id === editingDraftId ? entry : d))
      : [entry, ...drafts];

    setEditingDraftId(entry.id);
    if (preview) {
      setSampleDrafts(nextDrafts);
      show({ title: "Sample draft updated", body: "Sample mode drafts are local only." });
      return;
    }

    if (!writeOwnerDrafts(ownerId, nextDrafts)) {
      show({
        title: "Couldn’t save draft",
        body: "Browser storage is unavailable right now.",
        tone: "error",
      });
      return;
    }

    show({
      title: "Draft saved on this device",
      body: `"${entry.campaignName}" was saved for your account.`,
    });
  }

  function requestSend() {
    if (!selectedProperty || sending) return;
    const errors = validatePromotionInput(
      {
        category,
        campaignName,
        subject,
        message,
        discountPercent,
        firstEligibleNight,
        lastEligibleNight,
        hasRoom: Boolean(selectedRoom),
      },
      today || todayISO(),
    );
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      show({ title: "Check the form fields", body: Object.values(errors)[0], tone: "error" });
      return;
    }
    if (eligibleRecipients.length === 0) {
      show({
        title: "No eligible guests yet",
        body: "Only travelers who have booked this property can receive announcements.",
        tone: "error",
      });
      return;
    }

    const count = eligibleRecipients.length;
    setConfirmRequest({
      eyebrow: selectedProperty.name,
      title: `Send to ${count} ${count === 1 ? "guest" : "guests"}?`,
      description: `This delivers "${subject.trim()}" immediately to ${count} ${
        audience === "repeat_guests" ? "repeat" : "past"
      } ${count === 1 ? "guest’s" : "guests’"} LikeHome inbox.`,
      confirmLabel: "Send announcement",
      cancelLabel: "Keep editing",
      onConfirm: () => {
        void executeSend();
      },
    });
  }

  async function executeSend() {
    if (!selectedProperty || sending) return;
    setSending(true);

    const trimmedSubject = subject.trim();
    const { body } = formatPromotionAnnouncement({
      category,
      propertyName: selectedProperty.name,
      message,
      discountPercent,
      room: selectedRoom,
      firstEligibleNight,
      lastEligibleNight,
    });

    if (preview) {
      const now = new Date().toISOString();
      const simulated: Message[] = eligibleRecipients.map((r, idx) => ({
        id: `sample-sent-${Date.now()}-${idx}`,
        hotel_id: selectedProperty.id,
        recipient_id: r.account_id,
        subject: trimmedSubject,
        body,
        read_at: null,
        created_at: now,
        hotels: { name: selectedProperty.name },
      }));
      setSampleSentMessages((prev) => [...simulated, ...prev]);
      if (editingDraftId) {
        setSampleDrafts((prev) => prev.filter((d) => d.id !== editingDraftId));
      }
      setSending(false);
      resetComposer(selectedProperty.id);
      setTab("campaigns");
      show({
        title: "Sample announcement sent",
        body: "Sample mode simulates inbox delivery locally.",
      });
      return;
    }

    try {
      const res = await fetch(API_ROUTES.MESSAGES, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotel_id: selectedProperty.id,
          recipient_ids: eligibleRecipients.map((r) => r.account_id),
          subject: trimmedSubject,
          body,
        }),
      });
      const json = await res.json().catch(() => null);

      if (!res.ok) {
        show({
          title: "Couldn’t send announcement",
          body: typeof json?.error === "string" ? json.error : "Please try again.",
          tone: "error",
        });
        return;
      }

      if (editingDraftId) {
        writeOwnerDrafts(
          ownerId,
          drafts.filter((d) => d.id !== editingDraftId),
        );
      }

      const count = eligibleRecipients.length;
      resetComposer(selectedProperty.id);
      setReloadTick((n) => n + 1);
      setTab("campaigns");
      show({
        title: "Announcement sent",
        body: `Delivered to ${count} ${count === 1 ? "guest’s" : "guests’"} LikeHome inbox.`,
      });
    } catch {
      show({
        title: "Couldn’t send announcement",
        body: "Check your connection and try again.",
        tone: "error",
      });
    } finally {
      setSending(false);
    }
  }

  function handleLoadDraft(draft: PromotionDraft) {
    setEditingDraftId(draft.id);
    setPropertyId(draft.propertyId);
    setRoomId(draft.roomId);
    setCategory(draft.category);
    setAudience(draft.audience);
    setCampaignName(draft.campaignName);
    setSubject(draft.subject);
    setMessage(draft.message);
    setDiscountPercent(draft.discountPercent);
    setFirstEligibleNight(draft.firstEligibleNight);
    setLastEligibleNight(draft.lastEligibleNight);
    setFieldErrors({});
    setTab("create");
  }

  function handleReuseCopy(group: { hotelId: string; subject: string; body: string }) {
    const prop = properties.find((p) => p.id === group.hotelId) ?? selectedProperty;
    setEditingDraftId(null);
    if (prop) {
      setPropertyId(prop.id);
      setRoomId(prop.rooms[0]?.id ?? "");
    }
    setCategory("Hotel news");
    setCampaignName(group.subject.slice(0, MAX_CAMPAIGN_NAME));
    setSubject(group.subject.slice(0, MAX_PROMOTION_SUBJECT));
    setMessage(group.body.split("\n\nFeatured room:")[0].slice(0, MAX_PROMOTION_MESSAGE));
    setFirstEligibleNight("");
    setLastEligibleNight("");
    setFieldErrors({});
    setTab("create");
  }

  function requestDeleteDraft(draft: PromotionDraft) {
    setConfirmRequest({
      eyebrow: "Delete draft",
      title: `Delete "${draft.campaignName}"?`,
      description: "This removes the saved draft from this device.",
      confirmLabel: "Delete draft",
      cancelLabel: "Cancel",
      destructive: true,
      onConfirm: () => {
        const next = drafts.filter((d) => d.id !== draft.id);
        if (editingDraftId === draft.id) setEditingDraftId(null);
        if (preview) {
          setSampleDrafts(next);
        } else {
          writeOwnerDrafts(ownerId, next);
        }
        show({ title: "Draft deleted" });
      },
    });
  }

  if (!preview && listingsError) {
    return (
      <div className="space-y-4 font-sans">
        {isDevelopment && (
          <Button variant="secondary" size="sm" onClick={togglePreview}>
            Preview sample data
          </Button>
        )}
        <Card as="section" className="space-y-4">
          <div role="alert" className="space-y-1">
            <p className="text-base font-semibold text-ink">Couldn&apos;t load your properties</p>
            <p className="text-sm text-slate">
              Check your connection and try again to create or send announcements.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => router.refresh()}>
            Try again
          </Button>
        </Card>
      </div>
    );
  }

  if (!preview && initialProperties.length === 0) {
    return (
      <div className="space-y-4 font-sans">
        {isDevelopment && (
          <Button variant="secondary" size="sm" onClick={togglePreview}>
            Preview sample data
          </Button>
        )}
        <Card as="section" className="space-y-4">
          <div>
            <h2 className="font-serif text-2xl text-ink">No properties yet</h2>
            <p className="mt-1 text-sm text-slate">
              Add a property before creating guest announcements.
            </p>
          </div>
          <Button href={PAGE_ROUTES.LISTINGS_NEW}>Add property</Button>
        </Card>
      </div>
    );
  }

  const audienceCountLabel = hotelDataStatus.loading && !preview
    ? "Checking eligible guests…"
    : `${eligibleRecipients.length} eligible ${eligibleRecipients.length === 1 ? "guest" : "guests"}`;

  return (
    <div className="space-y-5 font-sans">
      {isDevelopment && (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" size="sm" onClick={togglePreview}>
            {preview ? "Return to live data" : "Preview sample data"}
          </Button>
          {preview && (
            <span className="text-xs text-slate">
              SAMPLE DATA — local preview only (not sent or saved)
            </span>
          )}
        </div>
      )}

      <Tabs
        label="Promotions sections"
        items={[
          { id: "create", label: "Create announcement" },
          { id: "campaigns", label: `Announcements (${drafts.length + sentGroups.length})` },
        ]}
        value={tab}
        onChange={setTab}
      >
        {tab === "create" ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
              <Card as="section" className="space-y-4 [&_label]:font-normal">
                <div>
                  <h2 className="font-serif text-[32px] leading-10 text-ink">Compose announcement</h2>
                  <p className="mt-1 text-sm text-slate">
                    Delivered straight to past guests&apos; LikeHome message inbox.
                  </p>
                </div>

                {selectedProperty && (
                  <PropertyPicker
                    id="promo-property"
                    label="Property"
                    value={selectedProperty.id}
                    options={properties.map((p) => ({
                      value: p.id,
                      label: `${p.name} · ${p.location}`,
                    }))}
                    onChange={handlePropertyChange}
                  />
                )}

                <div className="space-y-2">
                  <p id={categoryGroupId} className="text-base font-normal leading-5 text-ink">
                    Announcement type
                  </p>
                  <div role="group" aria-labelledby={categoryGroupId} className="flex flex-wrap gap-2">
                    {PROMOTION_CATEGORIES.map((cat) => (
                      <Chip
                        key={cat}
                        active={category === cat}
                        onClick={() => {
                          setCategory(cat);
                          clearError("room");
                          clearError("firstEligibleNight");
                          clearError("lastEligibleNight");
                        }}
                      >
                        {cat}
                      </Chip>
                    ))}
                  </div>
                </div>

                {category !== "Hotel news" && (
                  <div className="space-y-4">
                    {selectedProperty && selectedProperty.rooms.length > 0 ? (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Select
                          id="promo-room"
                          label="Room type"
                          value={selectedRoom?.id ?? ""}
                          error={fieldErrors.room}
                          options={selectedProperty.rooms.map((r) => ({
                            value: r.id,
                            label: `${r.roomType} · ${money(r.nightlyRateDollars)}/night`,
                          }))}
                          onChange={(event) => {
                            setRoomId(event.target.value);
                            clearError("room");
                          }}
                        />
                        <Select
                          id="promo-discount"
                          label="Highlighted discount"
                          value={String(discountPercent)}
                          options={DISCOUNT_OPTIONS.map((pct) => ({
                            value: String(pct),
                            label: selectedRoom
                              ? `${pct}% off (${money(
                                  computeDiscountedRate(selectedRoom.nightlyRateDollars, pct),
                                )}/night)`
                              : `${pct}% off`,
                          }))}
                          onChange={(event) => setDiscountPercent(Number(event.target.value))}
                        />
                      </div>
                    ) : (
                      <div className="rounded-control border border-edge bg-surface p-3 text-sm text-slate">
                        <p className="font-semibold text-ink">No rooms listed on this property yet</p>
                        <p className="mt-1">
                          Add a room in My listings to highlight a room rate, or switch the announcement type to Hotel news.
                        </p>
                        <FormError message={fieldErrors.room} className="mt-2" />
                      </div>
                    )}

                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field
                        id="promo-first-night"
                        type="date"
                        label="First suggested night"
                        min={today || undefined}
                        value={firstEligibleNight}
                        error={fieldErrors.firstEligibleNight}
                        onChange={(event) => {
                          setFirstEligibleNight(event.target.value);
                          clearError("firstEligibleNight");
                        }}
                      />
                      <Field
                        id="promo-last-night"
                        type="date"
                        label="Last suggested night"
                        min={firstEligibleNight || today || undefined}
                        value={lastEligibleNight}
                        error={fieldErrors.lastEligibleNight}
                        onChange={(event) => {
                          setLastEligibleNight(event.target.value);
                          clearError("lastEligibleNight");
                        }}
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <Select
                    id="promo-audience"
                    label="Audience"
                    value={audience}
                    hint={
                      preview
                        ? `${eligibleRecipients.length} sample recipients for this property.`
                        : hotelDataStatus.loading
                          ? "Loading past guests who booked this property…"
                          : `${eligibleRecipients.length} past ${
                              eligibleRecipients.length === 1 ? "guest" : "guests"
                            } who booked this property will receive this in their LikeHome inbox.`
                    }
                    options={[
                      {
                        value: "all_guests",
                        label: `All past guests (${allRecipients.length} eligible)`,
                      },
                      {
                        value: "repeat_guests",
                        label: `Repeat guests (${repeatRecipients.length} eligible)`,
                      },
                    ]}
                    onChange={(event) => setAudience(event.target.value as PromotionAudience)}
                  />
                  {!preview && hotelDataStatus.audienceError && (
                    <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-danger">
                      <span>{hotelDataStatus.audienceError}</span>
                      <button
                        type="button"
                        onClick={() => setReloadTick((n) => n + 1)}
                        className="font-semibold underline focus-visible:outline-2 focus-visible:outline-blue"
                      >
                        Retry
                      </button>
                    </div>
                  )}
                </div>

                <Field
                  id="promo-campaign-name"
                  label="Campaign name (for your drafts)"
                  placeholder="e.g., Winter weekend room openings"
                  maxLength={MAX_CAMPAIGN_NAME}
                  value={campaignName}
                  error={fieldErrors.campaignName}
                  hint={`${campaignName.trim().length}/${MAX_CAMPAIGN_NAME} characters`}
                  onChange={(event) => {
                    setCampaignName(event.target.value);
                    clearError("campaignName");
                  }}
                />

                <Field
                  id="promo-subject"
                  label="Inbox subject line"
                  placeholder="e.g., Coastal king rooms open this weekend"
                  maxLength={MAX_PROMOTION_SUBJECT}
                  value={subject}
                  error={fieldErrors.subject}
                  hint={`${subject.trim().length}/${MAX_PROMOTION_SUBJECT} characters`}
                  onChange={(event) => {
                    setSubject(event.target.value);
                    clearError("subject");
                  }}
                />

                <TextArea
                  id="promo-message"
                  label="Message to guests"
                  rows={4}
                  placeholder="Share what opened up or what guests should know about their next stay."
                  maxLength={MAX_PROMOTION_MESSAGE}
                  value={message}
                  error={fieldErrors.message}
                  hint={`${message.trim().length}/${MAX_PROMOTION_MESSAGE} characters`}
                  onChange={(event) => {
                    setMessage(event.target.value);
                    clearError("message");
                  }}
                />
              </Card>

              <aside className="lg:sticky lg:top-5">
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-serif text-[32px] leading-10 text-ink">Guest inbox preview</h2>
                    <Tag tone="blue">{category}</Tag>
                  </div>

                  <div className="space-y-3 rounded-lg border border-edge bg-surface p-4">
                    <p className="text-xs font-normal uppercase tracking-[0.06em] text-blue-dark">
                      From {selectedProperty?.name ?? "Your property"}
                    </p>
                    <p className="text-base font-semibold text-ink">
                      {subject.trim() || "Your inbox subject line appears here"}
                    </p>
                    <p className="text-sm font-medium text-ink">{formattedPreview.headline}</p>
                    <p className="whitespace-pre-line break-words text-sm leading-6 text-slate">
                      {formattedPreview.body}
                    </p>
                  </div>

                  {category !== "Hotel news" && selectedRoom && (
                    <div className="rounded-lg border border-edge bg-surface p-4">
                      <p className="text-xs font-normal uppercase tracking-[0.06em] text-slate">
                        {selectedRoom.roomType}
                      </p>
                      <p className="mt-1 font-serif text-3xl text-ink">
                        {money(discountedRate)}{" "}
                        <span className="font-sans text-sm font-normal text-slate">/ night</span>
                      </p>
                      <p className="mt-1 text-sm text-slate">
                        Standard rate {money(selectedRoom.nightlyRateDollars)} · {discountPercent}% off highlighted in message
                      </p>
                    </div>
                  )}

                  <p className="text-sm leading-6 text-slate">
                    Room availability and nightly checkout pricing are verified live when a traveler books. Announcements do not hold rooms or override overlapping-booking rules.
                  </p>
                </Card>
              </aside>
            </div>

            <Card as="section" className="space-y-4">
              <div>
                <h2 className="font-serif text-[32px] leading-10 text-ink">Review &amp; send</h2>
                <p className="mt-1 text-sm text-slate">
                  {audienceCountLabel} · Only past guests of {selectedProperty?.name ?? "this property"} can be messaged.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="secondary" onClick={handleSaveDraft} disabled={sending}>
                  {editingDraftId ? "Update draft" : "Save draft"}
                </Button>
                <Button
                  type="button"
                  loading={sending}
                  disabled={!preview && (hotelDataStatus.loading || eligibleRecipients.length === 0)}
                  onClick={requestSend}
                >
                  {`Send to ${eligibleRecipients.length} ${eligibleRecipients.length === 1 ? "guest" : "guests"}`}
                </Button>
                {editingDraftId && (
                  <Button type="button" variant="ghost" onClick={() => resetComposer()} disabled={sending}>
                    Clear &amp; start new
                  </Button>
                )}
              </div>
            </Card>
          </div>
        ) : (
          <div className="space-y-5">
            <Card as="section" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge pb-4">
                <div>
                  <h2 className="font-serif text-[32px] leading-10 text-ink">Saved drafts (this device)</h2>
                  <p className="mt-1 text-sm text-slate">
                    Drafts are stored in this browser for your owner account until you send or delete them.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    resetComposer();
                    setTab("create");
                  }}
                >
                  + New announcement
                </Button>
              </div>

              {drafts.length === 0 ? (
                <p className="py-4 text-sm text-slate">No saved drafts on this device yet.</p>
              ) : (
                <div className="divide-y divide-edge">
                  {drafts.map((draft) => {
                    const propName = propertyNames.get(draft.propertyId) ?? "Property";
                    return (
                      <div
                        key={draft.id}
                        className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-ink">{draft.campaignName}</span>
                            <Tag>{draft.category}</Tag>
                          </div>
                          <p className="truncate text-sm text-slate">
                            {propName} · Subject: “{draft.subject}”
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            aria-label={`Edit draft ${draft.campaignName}`}
                            onClick={() => handleLoadDraft(draft)}
                          >
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Delete draft ${draft.campaignName}`}
                            onClick={() => requestDeleteDraft(draft)}
                          >
                            Delete
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card as="section" className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-edge pb-4">
                <div>
                  <h2 className="font-serif text-[32px] leading-10 text-ink">Sent announcements</h2>
                  <p className="mt-1 text-sm text-slate">
                    Messages delivered to past guests&apos; LikeHome inboxes for{" "}
                    {selectedProperty?.name ?? "your selected property"}.
                  </p>
                </div>
                {selectedProperty && properties.length > 1 && (
                  <div className="w-full sm:w-64">
                    <PropertyPicker
                      id="sent-property-filter"
                      label="Property"
                      value={selectedProperty.id}
                      options={properties.map((p) => ({ value: p.id, label: p.name }))}
                      onChange={handlePropertyChange}
                    />
                  </div>
                )}
              </div>

              {!preview && hotelDataStatus.sentError ? (
                <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-danger">
                  <span>{hotelDataStatus.sentError}</span>
                  <button
                    type="button"
                    onClick={() => setReloadTick((n) => n + 1)}
                    className="font-semibold underline focus-visible:outline-2 focus-visible:outline-blue"
                  >
                    Retry
                  </button>
                </div>
              ) : !preview && hotelDataStatus.loading ? (
                <p role="status" className="py-4 text-sm text-slate">
                  Loading sent announcements…
                </p>
              ) : sentGroups.length === 0 ? (
                <p className="py-4 text-sm text-slate">
                  No announcements sent for {selectedProperty?.name ?? "this property"} yet.
                </p>
              ) : (
                <div className="divide-y divide-edge">
                  {sentGroups.map((group) => (
                    <div
                      key={group.key}
                      className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">{group.subject}</span>
                          <Tag tone="blue">
                            Sent to {group.recipientCount}{" "}
                            {group.recipientCount === 1 ? "guest" : "guests"}
                          </Tag>
                        </div>
                        <p className="line-clamp-2 text-sm text-slate">{group.body}</p>
                        <p className="text-xs text-slate">
                          {group.hotelName} · {group.readCount} read ·{" "}
                          {new Date(group.createdAt).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </p>
                      </div>

                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        aria-label={`Reuse copy from ${group.subject}`}
                        onClick={() => handleReuseCopy(group)}
                      >
                        Reuse copy
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}
      </Tabs>

      <ConfirmDialog request={confirmRequest} onDone={() => setConfirmRequest(null)} />
      <Toast toast={toast} onDismiss={dismiss} messageKey={messageKey} />
    </div>
  );
}
