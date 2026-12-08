"use client";

import useSWR from "swr";
import { formatDate } from "@/lib/utils";
import { DashboardPageHeader } from "@/components/dashboard/dashboard-page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const TEMPLATE_LABEL: Record<string, string> = {
  workout_card: "Workout card",
  renewal_reminder: "Renewal reminder",
  bill_receipt: "Bill",
};

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export default function WaHistoryPage() {
  const { data, isLoading } = useSWR("/api/admin/wa-log?limit=200", fetcher);
  const logs = data?.data ?? [];

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="WhatsApp send log"
        description="Outbound WhatsApp messages for this gym (Meta Cloud API)."
      />
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <div className="space-y-2">
          {logs.map((log: {
            id: string;
            type: string;
            status: string;
            memberName: string;
            sentAt: string;
            provider?: string | null;
            templateId?: string | null;
            Member?: { name: string };
          }) => (
            <Card key={log.id}>
              <CardContent className="py-3 flex flex-wrap items-center gap-2 justify-between">
                <div>
                  <p className="font-medium text-sm">{log.memberName ?? log.Member?.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(log.sentAt)} · {TEMPLATE_LABEL[log.templateId ?? ""] ?? log.type ?? "Message"}
                    {log.provider === "manual" ? " · sent by hand" : ""}
                  </p>
                </div>
                <Badge
                  variant={log.status === "FAILED" ? "destructive" : log.status === "SENT" || log.status === "DELIVERED" || log.status === "READ" ? "default" : "secondary"}
                >
                  {log.status}
                </Badge>
              </CardContent>
            </Card>
          ))}
          {logs.length === 0 && <p className="text-sm text-muted-foreground">No sends logged yet.</p>}
        </div>
      )}
    </div>
  );
}
