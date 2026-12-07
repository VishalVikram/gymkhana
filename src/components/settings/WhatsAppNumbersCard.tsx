"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { MAX_WHATSAPP_NUMBERS } from "@/domains/communications/whatsapp-numbers-shared";

type Row = { id: string; label: string; phone: string };

const newId = () => `n${Math.random().toString(36).slice(2, 10)}`;

/** Name the gym's WhatsApp numbers (Sales, Updates and marketing, ...). Staff pick one when sending. */
export function WhatsAppNumbersCard() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/settings/whatsapp-numbers")
      .then((r) => r.json())
      .then((body) => setRows((body?.data?.numbers ?? body?.numbers ?? []) as Row[]))
      .catch(() => toast.error("Could not load WhatsApp numbers"))
      .finally(() => setLoading(false));
  }, []);

  const update = (id: string, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/settings/whatsapp-numbers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ numbers: rows }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.details?.[0]?.message ?? body?.error?.message ?? "Could not save");
      }
      setRows((body?.data?.numbers ?? rows) as Row[]);
      toast.success("WhatsApp numbers saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>WhatsApp numbers</CardTitle>
        <CardDescription>
          Name each WhatsApp number your gym uses, for example Sales or Updates and marketing. Staff choose
          which one they are sending from on the WhatsApp queue page, and the choice is saved with each message.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <>
            {rows.map((r, i) => (
              <div key={r.id} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-center">
                <Input
                  placeholder={`Name for WhatsApp number ${i + 1}, e.g. Sales`}
                  value={r.label}
                  onChange={(e) => update(r.id, { label: e.target.value })}
                />
                <Input
                  placeholder="10 digit mobile number"
                  inputMode="tel"
                  value={r.phone}
                  onChange={(e) => update(r.id, { phone: e.target.value })}
                />
                <Button
                  variant="ghost"
                  aria-label={`Remove WhatsApp number ${i + 1}`}
                  onClick={() => setRows((prev) => prev.filter((x) => x.id !== r.id))}
                >
                  <Trash2 className="h-4 w-4 text-foreground" />
                </Button>
              </div>
            ))}
            {rows.length === 0 && <p className="text-sm text-muted-foreground">No numbers added yet.</p>}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={rows.length >= MAX_WHATSAPP_NUMBERS}
                onClick={() => setRows((prev) => [...prev, { id: newId(), label: "", phone: "" }])}
              >
                <Plus className="h-4 w-4 mr-1" />
                Add number
              </Button>
              <Button onClick={save} disabled={saving}>
                <Save className="h-4 w-4 mr-1" />
                {saving ? "Saving..." : "Save numbers"}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
