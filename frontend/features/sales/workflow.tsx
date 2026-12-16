"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { api } from "@/lib/api";
import {
  dealStages,
  label,
  localDate,
  message,
  taskStatuses,
  type RecordItem,
  type Resource,
} from "@/lib/crm";
import { useAuth } from "@/components/auth";
import { RecordDetail, RelatedRecords } from "@/features/records/record-detail";
import { DealBoard } from "./deal-board";
import { RecordForm } from "@/features/records/record-form";
import { RecordList } from "@/features/records/record-page";
import { Badge, useToast } from "@/components/ui";

export function DealList({ board = false }: { board?: boolean }) {
  return (
    <>
      <div
        className="inline-actions view-switch"
        role="group"
        aria-label="Deal view"
      >
        <Link
          className={board ? "button" : "button button-primary"}
          aria-current={!board ? "page" : undefined}
          href="/deals"
        >
          List
        </Link>
        <Link
          className={board ? "button button-primary" : "button"}
          aria-current={board ? "page" : undefined}
          href="/deals/board"
        >
          Board
        </Link>
      </div>
      {board ? (
        <>
          <header className="page-heading">
            <div>
              <h1>Deal pipeline</h1>
              <p>
                Move deals between stages or open a card to see its history.
              </p>
            </div>
          </header>
          <DealBoard />
        </>
      ) : (
        <RecordList
          resource="deals"
          ownerFilter
          filters={[
            { key: "stage", title: "Stage", options: dealStages },
            {
              key: "order",
              title: "Sort",
              options: ["Newest first", "Highest value", "Earliest close"],
            },
          ]}
        />
      )}
    </>
  );
}

export function TaskList() {
  return (
    <RecordList
      resource="tasks"
      filters={[
        { key: "view", title: "Due", options: ["upcoming", "overdue"] },
        { key: "status", title: "Status", options: taskStatuses },
        {
          key: "order",
          title: "Sort",
          options: ["Earliest due", "Latest due"],
        },
      ]}
      rowAction={(item, refresh) => (
        <TaskActions item={item} refresh={refresh} />
      )}
    />
  );
}

function TaskActions({
  item,
  refresh,
}: {
  item: RecordItem;
  refresh: () => void;
}) {
  const token = useAuth().session?.token;
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function change(status: "COMPLETED" | "CANCELLED") {
    setPending(true);
    setError("");
    try {
      await api(`/tasks/${item.id}/status`, {
        token,
        method: "PATCH",
        body: { status },
      });
      toast(status === "COMPLETED" ? "Task completed" : "Task cancelled");
      refresh();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setPending(false);
    }
  }
  if (item.status !== "PENDING") return <span className="muted">—</span>;
  return (
    <div>
      <div className="inline-actions">
        <button
          className="button"
          disabled={pending}
          onClick={() => void change("COMPLETED")}
        >
          Complete
        </button>
        <button
          className="button button-quiet"
          disabled={pending}
          onClick={() => void change("CANCELLED")}
        >
          Cancel task
        </button>
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function DealProgress({
  item,
  refresh,
}: {
  item: RecordItem;
  refresh: () => void;
}) {
  const token = useAuth().session?.token;
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const stage = String(new FormData(event.currentTarget).get("stage"));
    if (stage === item.stage) return;
    setPending(true);
    setError("");
    try {
      await api(`/deals/${item.id}/stage`, {
        token,
        method: "PATCH",
        body: { stage },
      });
      toast("Deal stage updated");
      refresh();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="card detail-card">
      <h2>Stage history</h2>
      <form className="activity-form" onSubmit={change}>
        <label>
          Stage
          <select aria-label="Stage" name="stage" defaultValue={item.stage}>
            {dealStages.map((stage) => (
              <option key={stage} value={stage}>
                {label(stage)}
              </option>
            ))}
          </select>
        </label>
        {error && (
          <p className="error-banner" role="alert">
            {error}
          </p>
        )}
        <button className="button" disabled={pending}>
          {pending ? "Updating…" : "Update stage"}
        </button>
      </form>
      {item.stageHistory?.length ? (
        <ul className="activity-list">
          {item.stageHistory.map((entry) => (
            <li key={entry.id}>
              <div className="inline-actions">
                <Badge value={entry.fromStage} />
                <span aria-hidden>→</span>
                <Badge value={entry.toStage} />
              </div>
              <small>
                {entry.actor.name} · {localDate(entry.createdAt)}
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No stage changes yet.</p>
      )}
    </section>
  );
}

function LinkedWork({
  item,
  resource,
  refresh,
}: {
  item: RecordItem;
  resource: "leads" | "deals";
  refresh: () => void;
}) {
  const [opening, setOpening] = useState<"deals" | "tasks" | null>(null);
  const toast = useToast();
  const preset: Partial<RecordItem> =
    resource === "leads" ? { leadId: item.id } : { dealId: item.id };
  if (opening === "deals") {
    preset.companyId = item.companyId;
    preset.contactId = item.contactId;
  }

  return (
    <>
      <RelatedRecords title="Tasks" resource="tasks" items={item.tasks} />
      <section className="card detail-card">
        <h2>Next steps</h2>
        <div className="inline-actions">
          <button className="button" onClick={() => setOpening("tasks")}>
            <Plus size={16} aria-hidden /> New task
          </button>
          {resource === "leads" && (
            <button className="button" onClick={() => setOpening("deals")}>
              <Plus size={16} aria-hidden /> New deal
            </button>
          )}
        </div>
      </section>
      {opening && (
        <RecordForm
          resource={opening}
          preset={preset}
          onClose={() => setOpening(null)}
          onSaved={() => {
            toast(opening === "tasks" ? "Task created" : "Deal created");
            setOpening(null);
            refresh();
          }}
        />
      )}
    </>
  );
}

export function SalesDetail({
  resource,
  id,
  assistant,
}: {
  resource: "leads" | "deals" | "tasks";
  id: string;
  assistant?: (item: RecordItem) => ReactNode;
}) {
  return (
    <RecordDetail
      resource={resource}
      id={id}
      renderExtra={(item, refresh) => {
        if (resource === "tasks")
          return (
            <section className="card detail-card">
              <h2>Follow-up</h2>
              <TaskActions item={item} refresh={refresh} />
              <TaskLinks item={item} />
            </section>
          );
        return (
          <>
            {resource === "deals" && (
              <DealProgress item={item} refresh={refresh} />
            )}
            <LinkedWork resource={resource} item={item} refresh={refresh} />
            {assistant?.(item)}
          </>
        );
      }}
    />
  );
}

function TaskLinks({ item }: { item: RecordItem }) {
  const links: { itemId?: string | null; resource: Resource; name: string }[] =
    [
      { itemId: item.leadId, resource: "leads", name: "Open lead" },
      { itemId: item.contactId, resource: "contacts", name: "Open contact" },
      { itemId: item.dealId, resource: "deals", name: "Open deal" },
    ];
  return (
    <div className="inline-actions">
      {links.map(
        ({ itemId, resource, name }) =>
          itemId && (
            <Link
              className="button"
              href={`/${resource}/${itemId}`}
              key={resource}
            >
              {name}
            </Link>
          ),
      )}
    </div>
  );
}
