"use client";

import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SelectNative } from "@/components/ui/select-native";

type PtItem = {
  id: string;
  planName: string;
  startDate: string;
  endDate: string;
  status: "ACTIVE" | "UPCOMING" | "ENDED";
  totalDays: number;
  attendedDays: number;
  remainingDays: number;
  daysLeft: number;
};
type PlanItem = { id: string; name: string; price: number | string; durationDays: number; planType?: "GYM" | "PT" };

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load");
  const body = await res.json();
  return (body?.data ?? body) as { items: PtItem[] };
};
const plansFetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load");
  const body = await res.json();
  return ((body?.data ?? body) as PlanItem[]).filter((p) => p.planType === "PT");
};

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const todayIst = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

/**
 * Personal training is an optional add-on to the gym plan. This card shows attendance for the
 * current PT period ("attended X of Y days") and lets staff add a PT plan for the member.
 */
export function MemberPtCard({ memberId }: { memberId: string }) {
  const { data, error, isLoading, mutate } = useSWR(
    `/api/pt-attendance?memberId=${encodeURIComponent(memberId)}`,
    fetcher,
  );
  const { data: ptPlans } = useSWR("/api/plans", plansFetcher);
  const { mutate: globalMutate } = useSWRConfig();
  const [adding, setAdding] = useState(false);
  const [planId, setPlanId] = useState("");
  const [startDate, setStartDate] = useState(todayIst());
  const [method, setMethod] = useState("UPI");
  const [saving, setSaving] = useState(false);

  // Until the PT request returns we do not know whether the member has a plan. Showing the empty
  // state (and the Add button) in that window made staff think the plan was missing.
  const loaded = data !== undefined;
  const items = data?.items ?? [];
  const current = items.find((i) => i.status !== "ENDED") ?? items[0];
  const canAdd = loaded && (ptPlans?.length ?? 0) > 0;
  if (loaded && !current && !canAdd) return null;

  const percent = current && current.totalDays > 0 ? Math.min(100, (current.attendedDays / current.totalDays) * 100) : 0;
  const chosen = ptPlans?.find((p) => p.id === planId);

  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/pt-enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId, planId, startDate, paymentMethod: method, recordPayment: true }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message ?? "Could not add personal training");
      toast.success("Personal training added");
      setAdding(false);
      setPlanId("");
      await mutate();
      globalMutate((key) => typeof key === "string" && key.startsWith("/api/pt-attendance"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not add personal training");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Personal training</CardTitle>
        {canAdd && !adding && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            {current && current.status !== "ENDED" ? "Add another PT plan" : "Add PT plan"}
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {!loaded ? (
          error && !isLoading ? (
            <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>Could not load personal training.</span>
              <Button size="sm" variant="ghost" onClick={() => mutate()}>
                Retry
              </Button>
            </div>
          ) : (
            <div className="space-y-2" aria-busy="true" aria-label="Loading personal training">
              <div className="h-8 w-40 animate-pulse rounded bg-muted" />
              <div className="h-2 w-full animate-pulse rounded-full bg-muted" />
              <div className="h-4 w-56 animate-pulse rounded bg-muted" />
            </div>
          )
        ) : current ? (
          <>
            <div>
              <span className="text-3xl font-bold">{current.attendedDays}</span>
              <span className="text-muted-foreground"> of {current.totalDays} days attended</span>
            </div>
            <p className="text-sm font-medium">
              {current.remainingDays} {current.remainingDays === 1 ? "class" : "classes"} remaining
            </p>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
            </div>
            <p className="text-sm text-muted-foreground">
              {current.planName}, {day(current.startDate)} to {day(current.endDate)}
              {current.status === "ACTIVE" ? `, ${current.daysLeft} days left` : ""}
              {current.status === "UPCOMING" ? ", starts soon" : ""}
              {current.status === "ENDED" ? ", ended" : ""}
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">No personal training plan for this member.</p>
        )}

        {adding && (
          <div className="space-y-3 rounded-md border p-3">
            <SelectNative value={planId} onChange={(e) => setPlanId(e.target.value)}>
              <option value="">Choose a PT plan</option>
              {ptPlans?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} - ₹{Number(p.price).toLocaleString("en-IN")} ({p.durationDays} days)
                </option>
              ))}
            </SelectNative>
            <div className="grid grid-cols-2 gap-3">
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              <SelectNative value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="BANK_TRANSFER">Bank transfer</option>
              </SelectNative>
            </div>
            <p className="text-xs text-muted-foreground">
              Records a payment of {chosen ? `₹${Number(chosen.price).toLocaleString("en-IN")}` : "the plan price"}. The gym plan dates do not change.
            </p>
            <div className="flex gap-2">
              <Button size="sm" onClick={save} disabled={saving || !planId}>
                {saving ? "Saving..." : "Save PT plan"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
