"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { Check, MessageCircle } from "lucide-react";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SelectNative } from "@/components/ui/select-native";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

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

type Sender = { id: string; label: string; phone: string };
const SENDER_KEY = "whatsapp-queue-sender";

const numbersFetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load");
  const body = await res.json();
  return (body?.data ?? body) as { numbers: Sender[] };
};

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load");
  const body = await res.json();
  return (body?.data ?? body) as { items: Item[] };
};

export default function WhatsAppQueuePage() {
  const { data, isLoading, mutate } = useSWR("/api/whatsapp/queue", fetcher);
  const { data: numbersData } = useSWR("/api/settings/whatsapp-numbers", numbersFetcher);
  const numbers = useMemo(() => numbersData?.numbers ?? [], [numbersData?.numbers]);
  const [senderId, setSenderId] = useState("");
  useEffect(() => {
    try {
      setSenderId(localStorage.getItem(SENDER_KEY) ?? "");
    } catch {
      /* private mode: start with no choice */
    }
  }, []);
  const sender = numbers.find((n) => n.id === senderId) ?? (numbers.length === 1 ? numbers[0] : null);
  const chooseSender = (id: string) => {
    setSenderId(id);
    try {
      localStorage.setItem(SENDER_KEY, id);
    } catch {
      /* ignore */
    }
  };
  const [tab, setTab] = useState<Kind>("WORKOUT");
  // Rows the staff opened in WhatsApp but have not yet confirmed.
  const [opened, setOpened] = useState<Set<string>>(new Set());
  // The row staff just opened in WhatsApp. When they come back to this tab we ask them to confirm.
  const [confirming, setConfirming] = useState<Item | null>(null);
  const awaiting = useRef<Item | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentCount, setSentCount] = useState<Record<Kind, number>>({ WORKOUT: 0, RENEWAL: 0, BILL: 0 });

  const items = useMemo(() => data?.items ?? [], [data?.items]);
  const counts = useMemo(() => {
    const c: Record<Kind, number> = { WORKOUT: 0, RENEWAL: 0, BILL: 0 };
    for (const i of items) c[i.kind] += 1;
    return c;
  }, [items]);
  const rows = items.filter((i) => i.kind === tab);
  const keyOf = (i: Item) => `${i.kind}:${i.refId}`;

  const post = useCallback(
    (item: Item, action: "OPENED" | "SENT") =>
      fetch("/api/whatsapp/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: item.kind, refId: item.refId, action, senderId: sender?.id }),
        keepalive: true,
      }),
    [sender?.id],
  );

  // Coming back from WhatsApp (tab or app focus) asks "did you press Send?".
  useEffect(() => {
    const onBack = () => {
      if (document.visibilityState === "visible" && awaiting.current) {
        setConfirming(awaiting.current);
        awaiting.current = null;
      }
    };
    document.addEventListener("visibilitychange", onBack);
    window.addEventListener("focus", onBack);
    return () => {
      document.removeEventListener("visibilitychange", onBack);
      window.removeEventListener("focus", onBack);
    };
  }, []);

  function onOpen(item: Item) {
    setOpened((s) => new Set(s).add(keyOf(item)));
    awaiting.current = item;
    void post(item, "OPENED").catch(() => toast.error("Could not log that WhatsApp was opened"));
  }

  async function confirmSent(item: Item) {
    setBusy(true);
    try {
      const res = await post(item, "SENT");
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        toast.error(body?.error?.message ?? `Could not confirm ${item.memberName}`);
        return;
      }
      setSentCount((c) => ({ ...c, [item.kind]: c[item.kind] + 1 }));
      setOpened((s) => {
        const next = new Set(s);
        next.delete(keyOf(item));
        return next;
      });
      setConfirming(null);
      await mutate();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="WhatsApp queue"
        description="Tap Open WhatsApp and press Send there. When you come back, the app asks you to confirm. Only confirmed rows leave the list."
      />

      {numbers.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">Send from</span>
          <SelectNative value={sender?.id ?? ""} onChange={(e) => chooseSender(e.target.value)} className="w-64">
            <option value="">Choose a WhatsApp number</option>
            {numbers.map((n) => (
              <option key={n.id} value={n.id}>
                {n.label} ({n.phone})
              </option>
            ))}
          </SelectNative>
          <span className="text-xs text-muted-foreground">
            WhatsApp links cannot pick the sender. Make sure this number is the one open in WhatsApp.
          </span>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Add your WhatsApp numbers in Settings, Notifications, so each message records which number sent it.
        </p>
      )}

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
                    <Button asChild variant={wasOpened ? "outline" : "default"} className={numbers.length > 0 && !sender ? "pointer-events-none opacity-50" : ""}>
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onOpen(item)}
                      >
                        <MessageCircle className="h-4 w-4 mr-1" />
                        Open WhatsApp
                      </a>
                    </Button>
                    <Button variant="outline" disabled={!wasOpened} onClick={() => setConfirming(item)}>
                      <Check className="h-4 w-4 mr-1" />
                      Confirm sent
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={confirming !== null} onOpenChange={(open) => !open && setConfirming(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Did you press Send for {confirming?.memberName}?</DialogTitle>
            <DialogDescription>
              Check the WhatsApp chat with {confirming?.phone}{sender ? ` on your ${sender.label} number` : ""}. The message should show a tick. Only tap
              Yes if it went out. Your name is saved with this confirmation.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(null)}>
              No, not sent yet
            </Button>
            <Button disabled={busy} onClick={() => confirming && confirmSent(confirming)}>
              {busy ? "Saving..." : "Yes, I sent it"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
