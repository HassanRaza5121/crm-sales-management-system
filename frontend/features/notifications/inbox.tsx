"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { api } from "@/lib/api";
import { localDateTime, message, type Page } from "@/lib/crm";
import { useApi } from "@/lib/use-api";
import { useAuth } from "@/components/auth";
import { Pagination, StatusPanel } from "@/components/ui";

type Notice = {
  id: string;
  kind: "LEAD_ASSIGNED" | "DEAL_WON";
  recordId: string;
  readAt: string | null;
  createdAt: string;
};
type Inbox = Page<Notice> & { unread: number };

export function NotificationBell() {
  const { data, refresh } = useApi<Inbox>("/notifications?limit=1");
  useEffect(() => {
    function update() {
      if (document.visibilityState === "visible") refresh();
    }
    const timer = window.setInterval(update, 45_000);
    window.addEventListener("relay:inbox", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("relay:inbox", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [refresh]);

  const unread = data?.unread ?? 0;
  return (
    <Link
      href="/notifications"
      className="icon-button inbox-bell"
      aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
    >
      <Bell size={19} aria-hidden />
      {unread > 0 && <span aria-hidden>{unread > 99 ? "99+" : unread}</span>}
    </Link>
  );
}

export function NotificationInbox() {
  const token = useAuth().session?.token;
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const result = useApi<Inbox>(`/notifications?page=${page}&limit=15`);

  async function mark(id?: string) {
    setBusy(true);
    setError("");
    try {
      await api(id ? `/notifications/${id}/read` : "/notifications/read", {
        token,
        method: "PATCH",
      });
      result.refresh();
      window.dispatchEvent(new Event("relay:inbox"));
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Notifications</h1>
          <p>Lead assignments and won deals</p>
        </div>
        <button
          className="button"
          disabled={busy || !result.data?.unread}
          onClick={() => void mark()}
        >
          Mark all as read
        </button>
      </header>
      {error && (
        <p role="alert" className="error-banner">
          {error}
        </p>
      )}
      <StatusPanel
        loading={result.loading}
        error={result.error}
        onRetry={result.refresh}
      />
      {result.data && (
        <section className="card inbox-card">
          {result.data.items.length ? (
            <ul className="feature-list">
              {result.data.items.map((item) => {
                const assigned = item.kind === "LEAD_ASSIGNED";
                return (
                  <li key={item.id} className="inbox-row">
                    <div>
                      <Link
                        className="record-link"
                        href={`/${assigned ? "leads" : "deals"}/${item.recordId}`}
                      >
                        {assigned
                          ? "A lead was assigned to you"
                          : "Your deal moved to Won"}
                      </Link>
                      <small>{localDateTime(item.createdAt)}</small>
                    </div>
                    {item.readAt ? (
                      <small>Read</small>
                    ) : (
                      <button
                        className="button"
                        aria-label={`Mark ${assigned ? "assignment" : "deal"} notification as read`}
                        disabled={busy}
                        onClick={() => void mark(item.id)}
                      >
                        Mark read
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>No notifications.</p>
          )}
          {result.data.total > result.data.limit && (
            <Pagination
              page={page}
              limit={result.data.limit}
              total={result.data.total}
              onPage={setPage}
            />
          )}
        </section>
      )}
    </>
  );
}
