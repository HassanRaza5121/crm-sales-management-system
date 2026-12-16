"use client";

import { ArrowLeft, Archive, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { api } from "@/lib/api";
import {
  calendarDate,
  itemName,
  label,
  localDate,
  localDateTime,
  message,
  type Activity,
  type Page,
  type RecordItem,
  type Resource,
} from "@/lib/crm";
import { resourceConfig } from "@/lib/resources";
import { useApi } from "@/lib/use-api";
import { useAuth } from "@/components/auth";
import { RecordForm } from "./record-form";
import {
  Badge,
  Modal,
  Pagination,
  StatusPanel,
  useToast,
} from "@/components/ui";

export function RelatedRecords({
  title,
  resource,
  items,
}: {
  title: string;
  resource: Resource;
  items?: RecordItem[];
}) {
  return (
    <section className="card detail-card">
      <h2>{title}</h2>
      {items?.length ? (
        <ul className="related-list">
          {items.map((item) => (
            <li key={item.id}>
              <Link href={`/${resource}/${item.id}`} className="record-link">
                {itemName(item)}
              </Link>
              {(item.stage ?? item.status) && (
                <Badge value={(item.stage ?? item.status)!} />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No related {title.toLowerCase()}.</p>
      )}
    </section>
  );
}

export function Activities({
  resource,
  item,
  refresh,
}: {
  resource: "leads" | "deals";
  item: RecordItem;
  refresh: () => void;
}) {
  const token = useAuth().session?.token;
  const toast = useToast();
  const [page, setPage] = useState(1);
  const activityPath = `/${resource}/${item.id}/activities`;
  const activity = useApi<Page<Activity>>(
    `${activityPath}?page=${page}&limit=20`,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const note = String(new FormData(form).get("note") ?? "").trim();
    if (!note || pending) return;
    setPending(true);
    setError("");
    try {
      await api(activityPath, {
        token,
        method: "POST",
        body: { note },
      });
      form.reset();
      toast("Activity added");
      setPage(1);
      activity.refresh();
      refresh();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="card detail-card">
      <h2>Activity</h2>
      <form className="activity-form" onSubmit={submit}>
        <label>
          Activity note
          <textarea
            name="note"
            maxLength={4000}
            placeholder="Record a conversation or next step…"
            required
          />
        </label>
        {error && (
          <p className="error-banner" role="alert">
            {error}
          </p>
        )}
        <button className="button" disabled={pending}>
          <Plus size={16} aria-hidden />
          {pending ? "Adding…" : "Add note"}
        </button>
      </form>
      <StatusPanel
        loading={activity.loading}
        error={activity.error}
        onRetry={activity.refresh}
      />
      {activity.data && activity.data.items.length > 0 && (
        <ul className="activity-list">
          {activity.data.items.map((entry) => (
            <li key={entry.id}>
              <p>{entry.note}</p>
              <small>
                {entry.author ? `${entry.author.name} · ` : ""}
                {localDate(entry.createdAt)}
              </small>
            </li>
          ))}
        </ul>
      )}
      {activity.data?.total === 0 && (
        <p className="muted">No activity recorded yet.</p>
      )}
      {activity.data &&
        (activity.data.total > activity.data.limit || page > 1) && (
          <Pagination
            page={page}
            limit={activity.data.limit}
            total={activity.data.total}
            onPage={setPage}
          />
        )}
    </section>
  );
}

function DirectoryReference({
  item,
  resource,
}: {
  item: RecordItem;
  resource: "companies" | "contacts";
}) {
  return item.archivedAt ? (
    <span>{itemName(item)} (archived)</span>
  ) : (
    <Link className="record-link" href={`/${resource}/${item.id}`}>
      {itemName(item)}
    </Link>
  );
}

export function RecordDetail({
  resource,
  id,
  renderExtra,
}: {
  resource: Resource;
  id: string;
  renderExtra?: (item: RecordItem, refresh: () => void) => ReactNode;
}) {
  const { session } = useAuth();
  const config = resourceConfig(resource);
  const result = useApi<RecordItem>(`/${resource}/${id}`);
  const toast = useToast();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const item = result.data;
  const canArchive =
    config.archive === "all" ||
    (config.archive === "admin" && session?.user.role === "ADMIN");

  async function archive() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await api(`/${resource}/${id}`, {
        token: session?.token,
        method: "DELETE",
      });
      toast(`${config.singular} archived`);
      router.push(`/${resource}`);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Link className="back-link" href={`/${resource}`}>
        <ArrowLeft size={16} aria-hidden /> {config.plural}
      </Link>
      <StatusPanel
        loading={result.loading}
        error={result.error}
        onRetry={result.refresh}
      />
      {item && (
        <>
          <header className="page-heading detail-heading">
            <div>
              <h1>{itemName(item)}</h1>
              <div className="detail-badges">
                {item.status && <Badge value={item.status} />}
                {item.stage && <Badge value={item.stage} />}
                {item.priority && <Badge value={item.priority} />}
              </div>
            </div>
            <div className="inline-actions">
              <button className="button" onClick={() => setEditing(true)}>
                <Pencil size={16} aria-hidden /> Edit
              </button>
              {canArchive && (
                <button
                  className="button button-quiet"
                  onClick={() => {
                    setError("");
                    setArchiving(true);
                  }}
                >
                  <Archive size={16} aria-hidden /> Archive
                </button>
              )}
            </div>
          </header>
          <div className="detail-grid">
            <section className="card detail-card">
              <h2>{config.singular} details</h2>
              <dl className="detail-fields">
                {config.fields
                  .filter(
                    (field) =>
                      field.key !== "name" &&
                      field.key !== "title" &&
                      field.key !== "password" &&
                      !field.reference,
                  )
                  .map((field) => {
                    const value = item[field.key as keyof RecordItem];
                    if (typeof value !== "string" || !value) return null;
                    const text =
                      config.columns
                        .find((column) => column.key === field.key)
                        ?.format?.(item) ??
                      (field.options
                        ? label(value)
                        : field.type === "date"
                          ? calendarDate(value)
                          : field.type === "datetime-local"
                            ? localDateTime(value)
                            : value);
                    return (
                      <div key={field.key}>
                        <dt>{field.title}</dt>
                        <dd>{text}</dd>
                      </div>
                    );
                  })}
                {item.owner && (
                  <div>
                    <dt>Owner</dt>
                    <dd>{item.owner.name}</dd>
                  </div>
                )}
                {item.assignee && (
                  <div>
                    <dt>Assignee</dt>
                    <dd>{item.assignee.name}</dd>
                  </div>
                )}
                {item.company && (
                  <div>
                    <dt>Company</dt>
                    <dd>
                      <DirectoryReference
                        item={item.company}
                        resource="companies"
                      />
                    </dd>
                  </div>
                )}
                {item.contact && (
                  <div>
                    <dt>Contact</dt>
                    <dd>
                      <DirectoryReference
                        item={item.contact}
                        resource="contacts"
                      />
                    </dd>
                  </div>
                )}
              </dl>
            </section>
            {(resource === "leads" || resource === "deals") && (
              <Activities
                key={item.id}
                resource={resource}
                item={item}
                refresh={result.refresh}
              />
            )}
            {resource === "companies" && (
              <RelatedRecords
                title="Contacts"
                resource="contacts"
                items={item.contacts}
              />
            )}
            {(resource === "companies" || resource === "contacts") && (
              <RelatedRecords
                title="Leads"
                resource="leads"
                items={item.leads}
              />
            )}
            {(resource === "leads" ||
              resource === "companies" ||
              resource === "contacts") && (
              <RelatedRecords
                title="Deals"
                resource="deals"
                items={item.deals}
              />
            )}
            {renderExtra?.(item, result.refresh)}
          </div>
          {editing && (
            <RecordForm
              resource={resource}
              item={item}
              onClose={() => setEditing(false)}
              onSaved={() => {
                toast("Changes saved");
                setEditing(false);
                result.refresh();
              }}
            />
          )}
          {archiving && (
            <Modal
              title={`Archive ${config.singular.toLowerCase()}`}
              onClose={() => {
                if (!pending) setArchiving(false);
              }}
            >
              <p>Archive {itemName(item)} and remove it from active lists?</p>
              {error && (
                <p className="error-banner" role="alert">
                  {error}
                </p>
              )}
              <div className="modal-actions">
                <button
                  className="button"
                  disabled={pending}
                  onClick={() => setArchiving(false)}
                >
                  Cancel
                </button>
                <button
                  className="button button-danger"
                  disabled={pending}
                  onClick={() => void archive()}
                >
                  {pending ? "Archiving…" : "Archive"}
                </button>
              </div>
            </Modal>
          )}
        </>
      )}
    </>
  );
}
