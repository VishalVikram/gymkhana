"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import useSWR from "swr";
import { toast } from "sonner";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { NewWorkoutCardForm } from "@/components/workouts/NewWorkoutCardForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { longDate, type MemberCardSummary } from "@/components/workouts/shared";

type CardItem = {
  id: string;
  title: string;
  period: "WEEKLY" | "MONTHLY";
  frequency: "DAILY" | "WEEKLY";
  startDate: string;
  endDate: string;
  active: boolean;
  content: string;
  trainerName: string | null;
  lastSentAt: string | null;
  lastSendError: string | null;
};

function cardLengthLabel(c: { period: "WEEKLY" | "MONTHLY"; startDate: string; endDate: string }): string {
  const days = Math.round((Date.parse(c.endDate) - Date.parse(c.startDate)) / 86400000) + 1;
  if (c.period === "MONTHLY") return "Monthly card";
  if (days === 7) return "Weekly card";
  return days === 1 ? "1 day card" : `${days} day card`;
}

const unwrap = async (res: Response) => {
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(body?.error?.message ?? (typeof body?.error === "string" ? body.error : null) ?? "Something went wrong");
  }
  return body?.data ?? body;
};
const cardsFetcher = async (url: string) => (await unwrap(await fetch(url))) as { items: CardItem[] };
const summaryFetcher = async (url: string) => (await unwrap(await fetch(url))) as { items: MemberCardSummary[] };

export default function MemberWorkoutCardsPage() {
  const params = useParams<{ memberId: string }>();
  const memberId = decodeURIComponent(params.memberId);
  const cards = useSWR(`/api/workout-cards?memberId=${encodeURIComponent(memberId)}`, cardsFetcher);
  const summary = useSWR("/api/workout-cards/summary", summaryFetcher);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const member = summary.data?.items.find((m) => m.memberId === memberId);
  const items = cards.data?.items ?? [];
  const current = items.filter((c) => c.active);
  const past = items.filter((c) => !c.active);

  function refresh() {
    cards.mutate();
    summary.mutate();
  }

  async function send(id: string, mode: "today" | "full") {
    setBusy(`${id}:${mode}`);
    try {
      await unwrap(
        await fetch(`/api/workout-cards/${id}/send`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode }),
        }),
      );
      toast.success(mode === "today" ? "Today's workout sent on WhatsApp" : "Full card sent on WhatsApp");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send");
    } finally {
      setBusy(null);
      refresh();
    }
  }

  async function remove(id: string) {
    if (!confirm("Delete this card?")) return;
    try {
      await unwrap(await fetch(`/api/workout-cards/${id}`, { method: "DELETE" }));
      toast.success("Card deleted");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete");
    }
    refresh();
  }

  const renderCard = (c: CardItem, canSend: boolean) => (
    <Card key={c.id}>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{c.title}</span>
          <Badge variant="secondary">{cardLengthLabel(c)}</Badge>
          <Badge variant="outline">{c.frequency === "DAILY" ? "Sent daily" : "Sent weekly"}</Badge>
          {c.lastSendError && <Badge variant="destructive" title={c.lastSendError}>Last send failed</Badge>}
        </div>
        <p className="text-xs text-muted-foreground">
          {longDate(c.startDate)} to {longDate(c.endDate)}
          {c.trainerName ? `, trainer ${c.trainerName}` : ""}
          {c.lastSentAt ? `, last sent ${longDate(c.lastSentAt)}` : ", not sent yet"}
        </p>
        <pre className="whitespace-pre-wrap font-sans text-sm">{c.content}</pre>
        <div className="flex flex-wrap gap-2">
          {canSend && (
            <>
              <Button size="sm" disabled={busy !== null} onClick={() => send(c.id, "today")}>
                {busy === `${c.id}:today` ? "Sending..." : "Send today's workout"}
              </Button>
              <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => send(c.id, "full")}>
                {busy === `${c.id}:full` ? "Sending..." : c.period === "WEEKLY" ? "Send full week" : "Send full month"}
              </Button>
            </>
          )}
          <Button size="sm" variant="ghost" onClick={() => remove(c.id)}>
            Delete
          </Button>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      <Link href="/dashboard/workouts/cards" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> All members
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{member?.name ?? "Member"}</h1>
          <p className="text-sm text-muted-foreground">
            {member?.updatedTill ? `Workout card updated till ${longDate(member.updatedTill)}` : "No workout card yet"}
          </p>
        </div>
        <Button onClick={() => setShowForm((v) => !v)}>{showForm ? "Close" : "New card"}</Button>
      </div>

      {member && member.state !== "OK" && (
        <div
          className={`flex items-center gap-2 rounded-lg border-2 p-3 text-sm font-medium ${
            member.state === "NOT_SENT" ? "border-amber-500 text-amber-700" : "border-red-500 text-red-600"
          }`}
        >
          <AlertTriangle className="h-4 w-4" />
          {member.state === "NOT_SENT" ? "Workout card not sent yet." : "Workout card not updated."}
        </div>
      )}

      {showForm && (
        <NewWorkoutCardForm
          memberId={memberId}
          onDone={() => {
            setShowForm(false);
            refresh();
          }}
        />
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Current card</h2>
        {cards.isLoading && <p className="text-sm text-muted-foreground">Loading...</p>}
        {!cards.isLoading && current.length === 0 && (
          <p className="text-sm text-muted-foreground">No active card. Click New card to write one.</p>
        )}
        {current.map((c) => renderCard(c, true))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Past cards ({past.length})</h2>
        {past.length === 0 && <p className="text-sm text-muted-foreground">No past cards.</p>}
        {past.map((c) => renderCard(c, false))}
      </section>
    </div>
  );
}
