"use client";

import { useState, type DragEvent } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import {
  dealStages,
  label,
  money,
  calendarDate,
  message,
  type Page,
  type RecordItem,
} from "@/lib/crm";
import { useApi } from "@/lib/use-api";
import { useAuth } from "@/components/auth";
import { Pagination, StatusPanel, useToast } from "@/components/ui";

type Stage = (typeof dealStages)[number];
type Dragged = { id: string; stage: Stage };

function nextStages(stage: Stage, admin: boolean): Stage[] {
  if (stage === "WON" || stage === "LOST")
    return admin ? ["NEW_OPPORTUNITY"] : [];
  return [dealStages[dealStages.indexOf(stage) + 1], "LOST"];
}

export function DealBoard() {
  const { session } = useAuth();
  const toast = useToast();
  const [version, setVersion] = useState(0);
  const [drag, setDrag] = useState<Dragged>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const admin = session?.user.role === "ADMIN";

  async function move(id: string, stage: Stage) {
    if (pending) return;
    setPending(true);
    setError("");
    setDrag(undefined);
    try {
      await api(`/deals/${id}/stage`, {
        token: session?.token,
        method: "PATCH",
        body: { stage },
      });
      toast(`Deal moved to ${label(stage)}`);
      setVersion((previous) => previous + 1);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {error && (
        <p role="alert" className="error-banner">
          {error}
        </p>
      )}
      <div
        className="deal-board"
        role="region"
        aria-label="Deal pipeline board"
        aria-busy={pending}
        tabIndex={0}
      >
        {dealStages.map((stage) => (
          <DealColumn
            key={stage}
            stage={stage}
            version={version}
            admin={admin}
            drag={drag}
            pending={pending}
            onDrag={setDrag}
            onMove={(id, target) => void move(id, target)}
          />
        ))}
      </div>
    </>
  );
}

function DealColumn({
  stage,
  version,
  admin,
  drag,
  pending,
  onDrag,
  onMove,
}: {
  stage: Stage;
  version: number;
  admin: boolean;
  drag?: Dragged;
  pending: boolean;
  onDrag: (item?: Dragged) => void;
  onMove: (id: string, target: Stage) => void;
}) {
  const [page, setPage] = useState(1);
  const result = useApi<Page<RecordItem>>(
    `/deals?stage=${stage}&page=${page}&limit=8`,
    version,
  );
  const targets = nextStages(stage, admin);
  const accepts =
    !!drag && !pending && nextStages(drag.stage, admin).includes(stage);

  function drop(event: DragEvent) {
    event.preventDefault();
    if (drag && accepts) onMove(drag.id, stage);
  }

  return (
    <section
      className={`card board-column${accepts ? " board-target" : ""}`}
      onDragOver={(event) => {
        if (accepts) event.preventDefault();
      }}
      onDrop={drop}
    >
      <h2>
        {label(stage)} {result.data && <small>{result.data.total}</small>}
      </h2>
      <StatusPanel
        loading={result.loading}
        error={result.error}
        onRetry={result.refresh}
      />
      {result.data?.items.length === 0 && (
        <p className="board-empty">No deals on this page</p>
      )}
      {result.data?.items.map((deal) => (
        <article
          className="card board-deal"
          key={deal.id}
          draggable={!pending && targets.length > 0}
          onDragStart={(event) => {
            event.dataTransfer.setData("text/plain", deal.id);
            event.dataTransfer.effectAllowed = "move";
            onDrag({ id: deal.id, stage });
          }}
          onDragEnd={() => onDrag(undefined)}
        >
          <Link className="record-link" href={`/deals/${deal.id}`}>
            {deal.title}
          </Link>
          <p>
            <strong>{money(deal.value ?? "0")}</strong> ·{" "}
            {calendarDate(deal.expectedCloseDate)}
          </p>
          {targets.length > 0 && (
            <select
              aria-label={`Move ${deal.title}`}
              disabled={pending}
              value=""
              onChange={(event) => {
                const target = targets.find(
                  (option) => option === event.target.value,
                );
                if (target) onMove(deal.id, target);
              }}
            >
              <option value="">Move to…</option>
              {targets.map((target) => (
                <option key={target} value={target}>
                  {label(target)}
                </option>
              ))}
            </select>
          )}
        </article>
      ))}
      {result.data && (result.data.total > result.data.limit || page > 1) && (
        <Pagination
          page={page}
          limit={result.data.limit}
          total={result.data.total}
          onPage={setPage}
        />
      )}
    </section>
  );
}
