"use client";

import {
  Activity,
  BriefcaseBusiness,
  CircleDollarSign,
  ListChecks,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { SalesTrends } from "@/features/reporting/sales-trends";
import { useAuth } from "@/components/auth";
import { DataTable, StatusPanel } from "@/components/ui";
import { calendarDate, label, leadStatuses, money } from "@/lib/crm";
import { useApi } from "@/lib/use-api";

type LeadStatus = (typeof leadStatuses)[number];
interface Metrics {
  totalLeads: number;
  openDeals: number;
  openPipelineValue: string;
  wonDealValue: string;
  pendingTasks: number;
  overdueTasks: number;
}
interface Snapshot extends Metrics {
  leadsByStatus: Record<LeadStatus, number>;
  wonRange: { from: string; to: string };
  representatives?: (Metrics & { id: string; name: string; active: boolean })[];
}
const statusColors = {
  NEW: "#567fbd",
  CONTACTED: "#6e62aa",
  QUALIFIED: "#168777",
  CONVERTED: "#38734d",
  LOST: "#ba626b",
};

function Metric({
  icon,
  title,
  value,
  detail,
  href,
}: {
  icon: ReactNode;
  title: string;
  value: string | number;
  detail: string;
  href: string;
}) {
  return (
    <article className="card metric-card">
      <header>
        <span className="metric-icon">{icon}</span>
        <Link href={href} className="metric-link">
          {title}
        </Link>
      </header>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

export default function Dashboard() {
  const admin = useAuth().session?.user.role === "ADMIN";
  const [range, setRange] = useState<{ from?: string; to?: string }>({});
  const [custom, setCustom] = useState(false);
  const [dateError, setDateError] = useState("");
  const query = new URLSearchParams();
  if (range.from && range.to) {
    query.set("from", range.from);
    query.set("to", range.to);
  }
  const result = useApi<Snapshot>(`/dashboard?${query}`);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const from = String(form.get("from"));
    const to = String(form.get("to"));
    if (from > to) {
      setDateError("The start date must be on or before the end date.");
      return;
    }
    setDateError("");
    setRange({ from, to });
  }

  const data = result.data;
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Dashboard</h1>
          <p>{admin ? "Team sales overview" : "Your sales overview"}</p>
        </div>
        <label className="filter-field">
          <span>Reporting period</span>
          <select
            aria-label="Reporting period"
            value={custom ? "custom" : "default"}
            onChange={(event) => {
              const next = event.target.value === "custom";
              setCustom(next);
              setDateError("");
              if (!next) setRange({});
            }}
          >
            <option value="default">Last 30 days</option>
            <option value="custom">Custom range</option>
          </select>
        </label>
      </header>
      {custom && (
        <form className="card date-filter" onSubmit={apply}>
          <label>
            From
            <input
              type="date"
              name="from"
              defaultValue={range.from ?? data?.wonRange.from}
              required
            />
          </label>
          <label>
            To
            <input
              type="date"
              name="to"
              defaultValue={range.to ?? data?.wonRange.to}
              required
            />
          </label>
          <button className="button button-primary">Apply dates</button>
          {dateError && (
            <p className="error-banner" role="alert">
              {dateError}
            </p>
          )}
        </form>
      )}
      <StatusPanel
        loading={result.loading}
        error={result.error}
        onRetry={result.refresh}
      />
      {data && (
        <>
          <div className="metric-grid">
            <Metric
              icon={<UsersRound size={20} />}
              title="Total leads"
              value={data.totalLeads}
              detail="Active lead records"
              href="/leads"
            />
            <Metric
              icon={<BriefcaseBusiness size={20} />}
              title="Open pipeline"
              value={money(data.openPipelineValue)}
              detail={`${data.openDeals} open ${data.openDeals === 1 ? "deal" : "deals"}`}
              href="/deals"
            />
            <Metric
              icon={<CircleDollarSign size={20} />}
              title="Won revenue"
              value={money(data.wonDealValue)}
              detail={`${calendarDate(data.wonRange.from)} – ${calendarDate(data.wonRange.to)}`}
              href="/deals"
            />
            <Metric
              icon={<ListChecks size={20} />}
              title="Pending tasks"
              value={data.pendingTasks}
              detail={`${data.overdueTasks} overdue`}
              href="/tasks"
            />
          </div>
          <section className="card dashboard-section">
            <div className="section-title">
              <Activity size={20} aria-hidden />
              <h2>Leads by status</h2>
            </div>
            <div className="status-breakdown">
              {leadStatuses.map((status) => {
                const count = data.leadsByStatus[status];
                const width = data.totalLeads
                  ? (100 * count) / data.totalLeads
                  : 0;
                return (
                  <div className="status-row" key={status}>
                    <span>{label(status)}</span>
                    <span className="status-track" aria-hidden>
                      <span
                        style={{
                          width: `${width}%`,
                          background: statusColors[status],
                        }}
                      />
                    </span>
                    <strong>{count}</strong>
                  </div>
                );
              })}
            </div>
          </section>
          <SalesTrends query={query.toString()} />
          {data.representatives && (
            <section className="card dashboard-section team-section">
              <div className="section-title">
                <UsersRound size={20} aria-hidden />
                <h2>Representative performance</h2>
              </div>
              {data.representatives.length ? (
                <DataTable
                  columns={[
                    "Representative",
                    "Leads",
                    "Open deals",
                    "Pipeline",
                    "Won revenue",
                    "Pending",
                    "Overdue",
                  ]}
                >
                  {data.representatives.map((rep) => (
                    <tr key={rep.id}>
                      <td>
                        <strong>{rep.name}</strong>
                        {!rep.active && (
                          <span className="muted"> · Inactive</span>
                        )}
                      </td>
                      <td>{rep.totalLeads}</td>
                      <td>{rep.openDeals}</td>
                      <td>{money(rep.openPipelineValue)}</td>
                      <td>{money(rep.wonDealValue)}</td>
                      <td>{rep.pendingTasks}</td>
                      <td>{rep.overdueTasks}</td>
                    </tr>
                  ))}
                </DataTable>
              ) : (
                <StatusPanel empty="No representatives yet." />
              )}
            </section>
          )}
        </>
      )}
    </>
  );
}
