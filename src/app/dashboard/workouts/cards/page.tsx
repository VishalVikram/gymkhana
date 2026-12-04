"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";
import { NewWorkoutCardForm } from "@/components/workouts/NewWorkoutCardForm";
import { longDate, type MemberCardSummary } from "@/components/workouts/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load");
  const body = await res.json();
  return (body?.data ?? body) as { items: MemberCardSummary[] };
};

export default function WorkoutCardsPage() {
  const { data, isLoading, mutate } = useSWR("/api/workout-cards/summary", fetcher);
  const [query, setQuery] = useState("");
  const [onlyAttention, setOnlyAttention] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const all = useMemo(() => data?.items ?? [], [data?.items]);
  const attention = all.filter((m) => m.state !== "OK").length;
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter(
      (m) =>
        (!onlyAttention || m.state !== "OK") &&
        (!q || m.name.toLowerCase().includes(q) || m.phone.includes(q)),
    );
  }, [all, query, onlyAttention]);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="Workout cards"
        description="Click a member to see all their cards and send today's workout or the full card on WhatsApp."
        actions={<Button onClick={() => setShowForm((v) => !v)}>{showForm ? "Close" : "New card for several members"}</Button>}
      />

      {showForm && (
        <NewWorkoutCardForm
          onDone={() => {
            setShowForm(false);
            mutate();
          }}
        />
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Input
          placeholder="Search by name or phone"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="max-w-sm"
        />
        <Button variant={onlyAttention ? "default" : "outline"} onClick={() => setOnlyAttention((v) => !v)}>
          Needs attention ({attention})
        </Button>
      </div>

      <div className="space-y-2">
        {isLoading && <p className="text-sm text-muted-foreground">Loading...</p>}
        {!isLoading && items.length === 0 && (
          <p className="text-sm text-muted-foreground">No members to show.</p>
        )}
        {items.map((m) => (
          <Link
            key={m.memberId}
            href={`/dashboard/workouts/cards/${encodeURIComponent(m.memberId)}`}
            className={`flex items-center justify-between rounded-lg border p-4 transition-colors hover:bg-muted/50 ${
              m.state === "NOT_UPDATED" || m.state === "NO_CARD"
                ? "border-2 border-red-500 bg-red-500/5"
                : m.state === "NOT_SENT"
                  ? "border-2 border-amber-500 bg-amber-500/5"
                  : ""
            }`}
          >
            <div className="space-y-1">
              <p className="font-medium">{m.name}</p>
              {m.state === "NO_CARD" && (
                <p className="flex items-center gap-1 text-sm font-medium text-red-600">
                  <AlertTriangle className="h-4 w-4" /> Workout card not updated. No card has been made yet.
                </p>
              )}
              {m.state === "NOT_UPDATED" && (
                <p className="flex items-center gap-1 text-sm font-medium text-red-600">
                  <AlertTriangle className="h-4 w-4" /> Workout card not updated. Last card ended{" "}
                  {m.updatedTill ? longDate(m.updatedTill) : ""}.
                </p>
              )}
              {m.state === "NOT_SENT" && (
                <p className="flex items-center gap-1 text-sm font-medium text-amber-700">
                  <AlertTriangle className="h-4 w-4" /> Workout card not sent yet. Updated till{" "}
                  {m.updatedTill ? longDate(m.updatedTill) : ""}.
                </p>
              )}
              {m.state === "OK" && (
                <p className="text-sm text-muted-foreground">
                  Updated till {m.updatedTill ? longDate(m.updatedTill) : ""}
                  {m.lastSentAt ? `, last sent ${longDate(m.lastSentAt)}` : ""}
                </p>
              )}
            </div>
            <ChevronRight className="h-5 w-5 text-muted-foreground" />
          </Link>
        ))}
      </div>
    </div>
  );
}
