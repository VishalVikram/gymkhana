"use client";

import useSWR from "swr";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type PtItem = {
  membershipId: string;
  planName: string;
  startDate: string;
  endDate: string;
  status: "ACTIVE" | "UPCOMING" | "ENDED";
  totalDays: number;
  attendedDays: number;
  daysLeft: number;
};

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load");
  const body = await res.json();
  return (body?.data ?? body) as { items: PtItem[] };
};

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** Shows "attended X of Y PT days" for the member's current PT plan. Renders nothing for non-PT members. */
export function MemberPtCard({ memberId }: { memberId: string }) {
  const { data } = useSWR(`/api/pt-attendance?memberId=${encodeURIComponent(memberId)}`, fetcher);
  const current = data?.items.find((i) => i.status !== "ENDED") ?? data?.items[0];
  if (!current) return null;

  const percent = current.totalDays > 0 ? Math.min(100, (current.attendedDays / current.totalDays) * 100) : 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Personal training</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <span className="text-3xl font-bold">{current.attendedDays}</span>
          <span className="text-muted-foreground"> of {current.totalDays} days attended</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
        </div>
        <p className="text-sm text-muted-foreground">
          {current.planName}, {day(current.startDate)} to {day(current.endDate)}
          {current.status === "ACTIVE" ? `, ${current.daysLeft} days left` : ""}
          {current.status === "ENDED" ? ", ended" : ""}
        </p>
      </CardContent>
    </Card>
  );
}
