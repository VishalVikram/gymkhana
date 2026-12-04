"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { SelectNative } from "@/components/ui/select-native";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type CardItem = {
  id: string;
  memberName: string;
  title: string;
  period: "WEEKLY" | "MONTHLY";
  frequency: "DAILY" | "WEEKLY";
  startDate: string;
  endDate: string;
  active: boolean;
  lastSentAt: string | null;
  lastSendError: string | null;
};
type MemberItem = { id: string; name: string; phone?: string };

const EXAMPLE = `Mon: Chest and triceps
Bench press 4 x 10
Incline dumbbell press 3 x 12

Tue: Back and biceps
Lat pulldown 4 x 10

Wed: Rest`;

const unwrap = async (res: Response) => {
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(body?.error?.message ?? (typeof body?.error === "string" ? body.error : null) ?? "Something went wrong");
  }
  return body?.data ?? body;
};
const cardsFetcher = async (url: string) => (await unwrap(await fetch(url))) as { items: CardItem[] };
const membersFetcher = async (url: string) => {
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  return (body?.members ?? body?.data?.members ?? []) as MemberItem[];
};

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

export default function WorkoutCardsPage() {
  const cards = useSWR("/api/workout-cards", cardsFetcher);
  const [showForm, setShowForm] = useState(false);

  async function act(url: string, method: string, okMessage: string) {
    try {
      await unwrap(await fetch(url, { method }));
      toast.success(okMessage);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    }
    cards.mutate();
  }

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="Workout cards"
        description="Write a workout for a member. It goes to their WhatsApp every day or every week while the card is active."
        actions={<Button onClick={() => setShowForm((v) => !v)}>{showForm ? "Close" : "New card"}</Button>}
      />

      {showForm && (
        <NewCardForm
          onDone={() => {
            setShowForm(false);
            cards.mutate();
          }}
        />
      )}

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Card</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead>Last sent</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cards.isLoading && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    Loading...
                  </TableCell>
                </TableRow>
              )}
              {!cards.isLoading && (cards.data?.items.length ?? 0) === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No workout cards yet. Click New card to write one.
                  </TableCell>
                </TableRow>
              )}
              {cards.data?.items.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.memberName}</TableCell>
                  <TableCell>
                    {c.title}{" "}
                    <Badge variant="secondary">{c.period === "WEEKLY" ? "Weekly card" : "Monthly card"}</Badge>{" "}
                    <Badge variant="outline">{c.frequency === "DAILY" ? "Sent daily" : "Sent weekly"}</Badge>
                  </TableCell>
                  <TableCell>
                    {shortDate(c.startDate)} to {shortDate(c.endDate)}{" "}
                    {!c.active && <Badge variant="outline">Not active</Badge>}
                  </TableCell>
                  <TableCell>
                    {c.lastSendError ? (
                      <Badge variant="destructive" title={c.lastSendError}>
                        Failed
                      </Badge>
                    ) : c.lastSentAt ? (
                      new Date(c.lastSentAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
                    ) : (
                      <span className="text-muted-foreground">Not sent yet</span>
                    )}
                  </TableCell>
                  <TableCell className="space-x-2 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => act(`/api/workout-cards/${c.id}/send`, "POST", "Sent on WhatsApp")}
                    >
                      Send now
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (confirm(`Delete the card for ${c.memberName}?`)) {
                          act(`/api/workout-cards/${c.id}`, "DELETE", "Card deleted");
                        }
                      }}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function NewCardForm({ onDone }: { onDone: () => void }) {
  const { data: members } = useSWR("/api/members?status=ACTIVE", membersFetcher);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState("");
  const [period, setPeriod] = useState<"WEEKLY" | "MONTHLY">("WEEKLY");
  const [frequency, setFrequency] = useState<"DAILY" | "WEEKLY">("WEEKLY");
  const [startDate, setStartDate] = useState(today());
  const [trainerName, setTrainerName] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const all = members ?? [];
    return (q ? all.filter((m) => m.name.toLowerCase().includes(q) || (m.phone ?? "").includes(q)) : all).slice(0, 60);
  }, [members, search]);

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/workout-cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberIds: [...picked],
          title,
          period,
          frequency,
          startDate,
          content,
          trainerName: trainerName.trim() || null,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        const issue = body?.error?.details?.[0]?.message;
        throw new Error(issue ?? body?.error?.message ?? "Could not save the card");
      }
      toast.success("Card saved. It goes out on the next morning run, or press Send now.");
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the card");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardContent className="grid gap-6 p-6 md:grid-cols-2">
        <div className="space-y-2">
          <p className="text-sm font-medium">1. Pick members ({picked.size} chosen)</p>
          <Input placeholder="Search by name or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="max-h-64 space-y-1 overflow-y-auto rounded-md border p-2">
            {shown.map((m) => (
              <label key={m.id} className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={picked.has(m.id)} onChange={() => toggle(m.id)} />
                {m.name} <span className="text-muted-foreground">{m.phone}</span>
              </label>
            ))}
            {shown.length === 0 && <p className="text-sm text-muted-foreground">No members found.</p>}
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-sm font-medium">2. Write the card</p>
          <Input placeholder="Title, for example Week 1 push and pull" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <SelectNative value={period} onChange={(e) => setPeriod(e.target.value as "WEEKLY" | "MONTHLY")}>
              <option value="WEEKLY">Weekly card (7 days)</option>
              <option value="MONTHLY">Monthly card (1 month)</option>
            </SelectNative>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <SelectNative value={frequency} onChange={(e) => setFrequency(e.target.value as "DAILY" | "WEEKLY")}>
            <option value="WEEKLY">Send on WhatsApp every week (full card)</option>
            <option value="DAILY">Send on WhatsApp every day (that day&apos;s workout)</option>
          </SelectNative>
          <Input placeholder="Trainer name (optional)" value={trainerName} onChange={(e) => setTrainerName(e.target.value)} />
          <Textarea rows={10} placeholder={EXAMPLE} value={content} onChange={(e) => setContent(e.target.value)} />
          <Button onClick={save} disabled={saving || picked.size === 0 || !title.trim() || !content.trim()}>
            {saving ? "Saving..." : `Save card for ${picked.size || "..."} member${picked.size === 1 ? "" : "s"}`}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
