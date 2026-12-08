"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type PtItem = {
  id: string;
  memberId: string;
  memberName: string;
  phone: string;
  planName: string;
  startDate: string;
  endDate: string;
  status: "ACTIVE" | "UPCOMING" | "ENDED";
  totalDays: number;
  attendedDays: number;
  remainingDays: number;
  daysLeft: number;
  lastVisit: string | null;
};

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load");
  const body = await res.json();
  return (body?.data ?? body) as { items: PtItem[] };
};

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export default function PtAttendancePage() {
  const { data, error, isLoading } = useSWR("/api/pt-attendance", fetcher);
  const [query, setQuery] = useState("");

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = data?.items ?? [];
    return q ? all.filter((i) => i.memberName.toLowerCase().includes(q) || i.phone.includes(q)) : all;
  }, [data?.items, query]);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="PT attendance"
        description="How many days each personal training member has come during their PT plan."
      />

      <Input
        placeholder="Search by name or phone"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="max-w-sm"
      />

      {error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          Couldn&apos;t load PT attendance. Refresh the page to try again.
        </p>
      )}

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Days attended</TableHead>
                <TableHead>Classes remaining</TableHead>
                <TableHead>Days left</TableHead>
                <TableHead>Last visit</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground">
                    Loading…
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && items.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground">
                    No PT members yet. Members appear here once they are on a PT plan.
                  </TableCell>
                </TableRow>
              )}
              {items.map((i) => (
                <TableRow key={i.id}>
                  <TableCell>
                    <Link href={`/dashboard/members/${i.memberId}`} className="font-medium hover:underline">
                      {i.memberName}
                    </Link>
                    <div className="text-xs text-muted-foreground">{i.phone}</div>
                  </TableCell>
                  <TableCell>
                    <div>{i.planName}</div>
                    <div className="text-xs text-muted-foreground">
                      {day(i.startDate)} to {day(i.endDate)}
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-lg font-semibold">{i.attendedDays}</span>
                    <span className="text-muted-foreground"> of {i.totalDays}</span>
                    <div
                      className="mt-1 h-2 w-36 overflow-hidden rounded-full bg-muted"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={i.totalDays}
                      aria-valuenow={i.attendedDays}
                      aria-label={`${i.attendedDays} of ${i.totalDays} days attended`}
                    >
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{
                          width: `${i.totalDays > 0 ? Math.min(100, Math.round((i.attendedDays / i.totalDays) * 100)) : 0}%`,
                        }}
                      />
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-lg font-semibold">{i.remainingDays}</span>
                  </TableCell>
                  <TableCell>
                    {i.status === "ENDED" ? (
                      <Badge variant="secondary">Ended</Badge>
                    ) : i.status === "UPCOMING" ? (
                      <Badge variant="outline">Starts {day(i.startDate)}</Badge>
                    ) : (
                      `${i.daysLeft} days`
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {i.lastVisit
                      ? new Date(i.lastVisit).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          timeZone: "Asia/Kolkata",
                        })
                      : "No visit yet"}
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
