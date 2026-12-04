"use client";

import Link from "next/link";
import useSWR from "swr";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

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
};

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load");
  const body = await res.json();
  return (body?.data ?? body) as { items: CardItem[] };
};

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** The member's current workout sheet: active cards first, with what was last sent. */
export function MemberWorkoutSheet({ memberId }: { memberId: string }) {
  const { data } = useSWR(`/api/workout-cards?memberId=${encodeURIComponent(memberId)}`, fetcher);
  const items = data?.items ?? [];
  const current = items.filter((c) => c.active);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Workout sheet</CardTitle>
        <Link href="/dashboard/workouts/cards" className="text-sm text-primary underline">
          Add or manage cards
        </Link>
      </CardHeader>
      <CardContent className="space-y-4">
        {current.length === 0 && (
          <p className="text-sm text-muted-foreground">No active workout card for this member.</p>
        )}
        {current.map((c) => (
          <div key={c.id} className="space-y-2 rounded-md border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{c.title}</span>
              <Badge variant="secondary">{c.period === "WEEKLY" ? "Weekly card" : "Monthly card"}</Badge>
              <Badge variant="outline">{c.frequency === "DAILY" ? "Sent daily" : "Sent weekly"}</Badge>
              <span className="text-xs text-muted-foreground">
                {day(c.startDate)} to {day(c.endDate)}
                {c.trainerName ? `, trainer ${c.trainerName}` : ""}
              </span>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-sm">{c.content}</pre>
            <p className="text-xs text-muted-foreground">
              {c.lastSentAt ? `Last sent ${day(c.lastSentAt)}` : "Not sent yet"}
            </p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
