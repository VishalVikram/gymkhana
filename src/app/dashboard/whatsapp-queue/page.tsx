"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { Check, MessageCircle } from "lucide-react";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type Kind = "WORKOUT" | "RENEWAL" | "BILL";
type Item = {
  kind: Kind;
  refId: string;
  memberId: string;
  memberName: string;
  phone: string;
  link: string;
  detail: string;
};

const TABS: { kind: Kind; label: string }[] = [
  { kind: "WORKOUT", label: "Workouts" },
  { kind: "RENEWAL", label: "Renewals" },
  { kind: "BILL", label: "Receipts" },
];

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load");
  const body = await res.json();
  return (body?.data ?? body) as { items: Item[] };
};

export default function WhatsAppQueuePage() {
  const { data, isLoading, mutate } = useSWR("/api/whatsapp/queue", fetcher);
  const [tab, setTab] = useState<Kind>("WORKOUT");
  // Rows the staff opened in WhatsApp but have not yet confirmed.
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [sentCount, setSentCount] = useState<Record<Kind, number>>({ WORKOUT: 0, RENEWAL: 0, BILL: 0 });

  const items = useMemo(() => data?.items ?? [], [data?.items]);
  const counts = useMemo(() => {
    const c: Record<Kind, number> = { WORKOUT: 0, RENEWAL: 0, BILL: 0 };
    for (const i of items) c[i.kind] += 1;
    return c;
  }, [items]);
  const rows = items.filter((i) => i.kind === tab);
  const keyOf = (i: Item) => `${i.kind}:${i.refId}`;

  async function markSent(item: Item) {
    const res = await fetch("/api/whatsapp/queue", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: item.kind, refId: item.refId }),
    });
    if (!res.ok) {
      toast.error(`Could not mark ${item.memberName} as sent`);
      return;
    }
    setSentCount((c) => ({ ...c, [item.kind]: c[item.kind] + 1 }));
    setOpened((s) => {
      const next = new Set(s);
      next.delete(keyOf(item));
      return next;
    });
    await mutate();
  }

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="WhatsApp queue"
        description="Tap Open WhatsApp, press Send in WhatsApp, come back and tap Mark sent. Sent rows leave the list."
      />

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Button
            key={t.kind}
            variant={tab === t.kind ? "default" : "outline"}
            onClick={() => setTab(t.kind)}
          >
            {t.label} ({counts[t.kind]})
          </Button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        Sent this session: {sentCount[tab]} · Left to send: {counts[tab]}
      </p>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing left to send here.</p>
      ) : (
        <div className="space-y-2">
          {rows.map((item) => {
            const wasOpened = opened.has(keyOf(item));
            return (
              <Card key={keyOf(item)}>
                <CardContent className="py-3 flex flex-wrap items-center gap-3 justify-between">
                  <div>
                    <p className="font-medium text-sm">{item.memberName}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.phone} · {item.detail}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {wasOpened && <Badge variant="secondary">Opened</Badge>}
                    <Button asChild variant={wasOpened ? "outline" : "default"}>
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setOpened((s) => new Set(s).add(keyOf(item)))}
                      >
                        <MessageCircle className="h-4 w-4 mr-1" />
                        Open WhatsApp
                      </a>
                    </Button>
                    <Button variant="outline" onClick={() => markSent(item)}>
                      <Check className="h-4 w-4 mr-1" />
                      Mark sent
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
