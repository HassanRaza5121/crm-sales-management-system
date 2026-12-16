"use client";

import { BarChart3 } from "lucide-react";
import { calendarDate, money } from "@/lib/crm";
import { useApi } from "@/lib/use-api";
import { DataTable, StatusPanel } from "@/components/ui";

type Trend = {
  week: string;
  leads: number;
  wonDeals: number;
  wonValue: string;
};

export function SalesTrends({ query }: { query: string }) {
  const result = useApi<Trend[]>(`/dashboard/trends?${query}`);
  const maxLeads = Math.max(
    1,
    ...(result.data ?? []).map((item) => item.leads),
  );
  const maxValue = Math.max(
    1,
    ...(result.data ?? []).map((item) => Number(item.wonValue)),
  );

  return (
    <section className="card dashboard-section">
      <div className="section-title">
        <BarChart3 size={20} aria-hidden />
        <h2>Weekly sales trends</h2>
      </div>
      <StatusPanel
        loading={result.loading}
        error={result.error}
        onRetry={result.refresh}
      />
      {result.data && (
        <DataTable
          columns={["Week of (UTC)", "New leads", "Deals won", "Won revenue"]}
        >
          {result.data.map((item) => (
            <tr key={item.week}>
              <td>{calendarDate(item.week)}</td>
              <td>
                <div className="trend-value">
                  <span>{item.leads}</span>
                  <span className="status-track" aria-hidden>
                    <span
                      style={{
                        width: `${(item.leads / maxLeads) * 100}%`,
                        background: "#567fbd",
                      }}
                    />
                  </span>
                </div>
              </td>
              <td>{item.wonDeals}</td>
              <td>
                <div className="trend-value">
                  <span>{money(item.wonValue)}</span>
                  <span className="status-track" aria-hidden>
                    <span
                      style={{
                        width: `${(Number(item.wonValue) / maxValue) * 100}%`,
                        background: "#168777",
                      }}
                    />
                  </span>
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </section>
  );
}
