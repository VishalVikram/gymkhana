"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNative } from "@/components/ui/select-native";

type Trainer = { id: string; name: string; isTrainer?: boolean; commissionRate?: number | string | null };
type MemberItem = { id: string; name: string; phone?: string };

const listFetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) return null;
  return res.json();
};

const istNow = () => new Date(Date.now() + 330 * 60000);

export function AddCommissionForm({ onDone }: { onDone: () => void }) {
  const { data: users } = useSWR<Trainer[] | null>("/api/users", listFetcher);
  const { data: memberData } = useSWR<{ members?: MemberItem[] } | null>("/api/members?status=ACTIVE", listFetcher);

  const trainers = useMemo(
    () => (Array.isArray(users) ? users.filter((u) => u.isTrainer && u.commissionRate != null) : []),
    [users],
  );
  const members = memberData?.members ?? [];

  const now = istNow();
  const [trainerId, setTrainerId] = useState("");
  const [memberId, setMemberId] = useState("");
  const [baseAmount, setBaseAmount] = useState("");
  const [month, setMonth] = useState(String(now.getUTCMonth() + 1));
  const [year, setYear] = useState(String(now.getUTCFullYear()));
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const trainer = trainers.find((t) => t.id === trainerId);
  const preview =
    trainer && baseAmount ? (Number(baseAmount) * Number(trainer.commissionRate)) / 100 : null;

  const save = async () => {
    if (!trainerId || !memberId || !baseAmount) {
      toast.error("Pick a trainer, a member and enter the amount the commission is based on.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/trainers/commissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          trainerId,
          memberId,
          baseAmount: Number(baseAmount),
          month: Number(month),
          year: Number(year),
          notes: notes || undefined,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        toast.error(body?.error || "Could not add the commission");
        return;
      }
      toast.success("Commission added");
      onDone();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 rounded-lg border border-border bg-card p-4">
      <h3 className="font-semibold">Add commission</h3>
      {trainers.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No trainers yet. Open Employees, edit an employee, tick &quot;This person is a trainer&quot; and set a
          commission rate.
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-medium">Trainer</label>
          <SelectNative value={trainerId} onChange={(e) => setTrainerId(e.target.value)}>
            <option value="">Choose a trainer</option>
            {trainers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({String(t.commissionRate)}%)
              </option>
            ))}
          </SelectNative>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Member</label>
          <SelectNative value={memberId} onChange={(e) => setMemberId(e.target.value)}>
            <option value="">Choose a member</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </SelectNative>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Amount the commission is based on (₹)</label>
          <Input type="number" min={1} value={baseAmount} onChange={(e) => setBaseAmount(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Month</label>
          <SelectNative value={month} onChange={(e) => setMonth(e.target.value)}>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {new Date(2000, i, 1).toLocaleString("en-IN", { month: "long" })}
              </option>
            ))}
          </SelectNative>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Year</label>
          <Input type="number" value={year} onChange={(e) => setYear(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Notes (optional)</label>
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {preview != null ? `Commission: ₹${preview.toFixed(2)}` : ""}
        </p>
        <Button type="button" onClick={save} disabled={saving || trainers.length === 0}>
          {saving ? "Saving…" : "Add commission"}
        </Button>
      </div>
    </div>
  );
}
