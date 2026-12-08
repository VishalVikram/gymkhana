"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type VisitRow = {
  memberId: string;
  memberName: string;
  firstEntryAt: string;
  limitEndsAt: string;
  state: "IN_LIMIT" | "ENDED";
  blockedUntil: string | null;
  cardStatus: string | null;
  cardError: string | null;
};
type Payload = { minutes: number; visits: VisitRow[] };

const fetcher = async (url: string): Promise<Payload> => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load gym visits");
  const body = await res.json();
  return (body?.data ?? body) as Payload;
};

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });

function left(ms: number): string {
  if (ms <= 0) return "ending now";
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return m >= 1 ? `${m} min left` : `${s}s left`;
}

const CARD_LABEL: Record<string, { text: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  SENT: { text: "Workout card sent", variant: "default" },
  FAILED: { text: "Card send failed", variant: "destructive" },
  NO_CARD: { text: "No active workout card", variant: "secondary" },
  OFF: { text: "Card sending off", variant: "outline" },
  PENDING: { text: "Sending card", variant: "outline" },
};

/**
 * Admin view of the gym visit limit. Polls every 20 seconds; each poll also ends any visit whose
 * limit ran out, so the block and the workout card happen even without a door device.
 */
export function GymVisitsPanel() {
  const { data, error } = useSWR("/api/attendance/visit-limits", fetcher, { refreshInterval: 20_000 });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const visits = data?.visits ?? [];
  const ended = visits.filter((v) => v.state === "ENDED").length;

  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-3 border-b">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-lg font-semibold">Gym visits today</CardTitle>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            {data ? (data.minutes > 0 ? `Limit ${data.minutes} min` : "Visit limit off") : null}
            <Badge variant="secondary">{ended} ended</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-4">
        {error && <p className="text-sm text-destructive">Could not load gym visits.</p>}
        {!data && !error && <p className="text-sm text-muted-foreground">Loading…</p>}
        {data && visits.length === 0 && <p className="text-sm text-muted-foreground">No check-ins yet today.</p>}
        <ul className="divide-y">
          {visits.slice(0, 20).map((v) => {
            const card = v.cardStatus ? CARD_LABEL[v.cardStatus] : null;
            return (
              <li key={v.memberId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <Link href={`/dashboard/members/${v.memberId}`} className="font-medium hover:underline">
                    {v.memberName}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    In at {time(v.firstEntryAt)}
                    {data && data.minutes > 0 ? `, limit ends ${time(v.limitEndsAt)}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {v.state === "ENDED" ? (
                    <Badge variant="destructive">Visit ended, entry blocked until tomorrow</Badge>
                  ) : data && data.minutes > 0 ? (
                    <Badge variant="outline">{left(new Date(v.limitEndsAt).getTime() - now)}</Badge>
                  ) : (
                    <Badge variant="outline">Checked in</Badge>
                  )}
                  {card && (
                    <Badge variant={card.variant} title={v.cardError ?? undefined}>
                      {card.text}
                    </Badge>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
