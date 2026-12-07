"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SelectNative } from "@/components/ui/select-native";
import { WORKOUT_TEMPLATES } from "@/components/workouts/workout-templates";

type MemberItem = { id: string; name: string; phone?: string };

const EXAMPLE = `Mon: Chest and triceps
Bench press 4 x 10
Incline dumbbell press 3 x 12

Tue: Back and biceps
Lat pulldown 4 x 10

Wed: Rest`;

const membersFetcher = async (url: string) => {
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  return (body?.members ?? body?.data?.members ?? []) as MemberItem[];
};

const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

/** Write a workout card. Pass memberId to write it for one member, or leave it out to pick several. */
export function NewWorkoutCardForm({ memberId, onDone }: { memberId?: string; onDone: () => void }) {
  const { data: members } = useSWR(memberId ? null : "/api/members?status=ACTIVE", membersFetcher);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set(memberId ? [memberId] : []));
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState<"1" | "7" | "14" | "month">("7");
  const [frequency, setFrequency] = useState<"DAILY" | "WEEKLY">("WEEKLY");
  const [startDate, setStartDate] = useState(today());
  const [trainerName, setTrainerName] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);

  function applyTemplate(id: string) {
    const t = WORKOUT_TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    setTitle(t.title);
    setContent(t.content);
    setDuration(String(t.durationDays) as "1" | "7" | "14");
    setFrequency("WEEKLY");
  }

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
          memberIds: memberId ? [memberId] : [...picked],
          title,
          period: duration === "month" ? "MONTHLY" : "WEEKLY",
          ...(duration === "1" || duration === "14" ? { durationDays: Number(duration) } : {}),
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
      <CardContent className={memberId ? "p-6" : "grid gap-6 p-6 md:grid-cols-2"}>
        {!memberId && (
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
        )}

        <div className="space-y-3">
          <p className="text-sm font-medium">2. Write the card</p>
          <SelectNative value="" onChange={(e) => applyTemplate(e.target.value)}>
            <option value="">Start from a template (optional)</option>
            {WORKOUT_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </SelectNative>
          <Input placeholder="Title, for example Week 1 push and pull" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <SelectNative value={duration} onChange={(e) => setDuration(e.target.value as "1" | "7" | "14" | "month")}>
              <option value="1">1 day card</option>
              <option value="7">1 week card (7 days)</option>
              <option value="14">2 week card (14 days)</option>
              <option value="month">Monthly card (1 month)</option>
            </SelectNative>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <SelectNative value={frequency} onChange={(e) => setFrequency(e.target.value as "DAILY" | "WEEKLY")}>
            <option value="WEEKLY">Send on WhatsApp every week (full card)</option>
            <option value="DAILY">Send on WhatsApp every day (that day&apos;s workout)</option>
          </SelectNative>
          <Input placeholder="Trainer name (optional)" value={trainerName} onChange={(e) => setTrainerName(e.target.value)} />
          <Textarea rows={10} placeholder={EXAMPLE} value={content} onChange={(e) => setContent(e.target.value)} />
          <Button onClick={save} disabled={saving || (!memberId && picked.size === 0) || !title.trim() || !content.trim()}>
            {saving ? "Saving..." : memberId ? "Save card" : `Save card for ${picked.size || "..."} member${picked.size === 1 ? "" : "s"}`}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
