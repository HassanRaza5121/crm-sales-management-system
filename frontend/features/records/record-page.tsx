"use client";

import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import {
  itemName,
  label,
  leadSources,
  leadStatuses,
  message,
  type Page,
  type RecordItem,
  type Resource,
} from "@/lib/crm";
import { resourceConfig } from "@/lib/resources";
import { useApi, useDebounced } from "@/lib/use-api";
import { useAuth } from "@/components/auth";
import { RecordForm, RecordLookup } from "./record-form";
import { LeadCsvActions } from "@/features/leads/lead-csv";
import {
  Badge,
  DataTable,
  Modal,
  Pagination,
  StatusPanel,
  useToast,
} from "@/components/ui";

export interface ListFilter {
  key: string;
  title: string;
  options: readonly string[];
}

const leadFilters: ListFilter[] = [
  { key: "status", title: "Status", options: leadStatuses },
  { key: "source", title: "Source", options: leadSources },
  {
    key: "order",
    title: "Sort",
    options: [
      "Newest first",
      "Oldest first",
      "Name A–Z",
      "Name Z–A",
      "Priority high first",
    ],
  },
];
const sorting: Record<string, [string, string]> = {
  "Newest first": ["createdAt", "desc"],
  "Oldest first": ["createdAt", "asc"],
  "Name A–Z": ["name", "asc"],
  "Name Z–A": ["name", "desc"],
  "Priority high first": ["priority", "desc"],
  "Highest value": ["value", "desc"],
  "Earliest close": ["expectedCloseDate", "asc"],
  "Earliest due": ["dueDate", "asc"],
  "Latest due": ["dueDate", "desc"],
};

export function RecordList({
  resource,
  filters = resource === "leads" ? leadFilters : [],
  ownerFilter = resource === "leads",
  rowAction,
}: {
  resource: Resource;
  filters?: ListFilter[];
  ownerFilter?: boolean;
  rowAction?: (item: RecordItem, refresh: () => void) => ReactNode;
}) {
  const config = resourceConfig(resource);
  const { session } = useAuth();
  const admin = session?.user.role === "ADMIN";
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [params, setParams] = useState<Record<string, string>>({});
  const [showOwner, setShowOwner] = useState(false);
  const [editing, setEditing] = useState<RecordItem | "new" | null>(null);
  const [toggle, setToggle] = useState<RecordItem | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const query = new URLSearchParams({ page: String(page), limit: "12" });
  const debounced = useDebounced(search);
  if (debounced.trim()) query.set("search", debounced.trim());
  for (const [key, value] of Object.entries(params)) {
    if (!value) continue;
    if (key === "order") {
      const selected = sorting[value];
      if (selected) {
        if (resource !== "tasks") query.set("sort", selected[0]);
        query.set("direction", selected[1]);
      }
    } else query.set(key, value);
  }
  const result = useApi<Page<RecordItem>>(
    resource === "users" && !admin ? null : `/${resource}?${query}`,
  );
  const updateFilter = (key: string, value: string) => {
    setParams((previous) => ({ ...previous, [key]: value }));
    setPage(1);
  };

  async function changeUser() {
    if (!toggle || pending) return;
    setPending(true);
    setError("");
    try {
      await api(`/users/${toggle.id}`, {
        token: session?.token,
        method: "PATCH",
        body: { active: !toggle.active },
      });
      toast(toggle.active ? "User deactivated" : "User activated");
      setToggle(null);
      result.refresh();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setPending(false);
    }
  }

  if (resource === "users" && !admin)
    return <StatusPanel error="Administrator access is required." />;
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>{config.plural}</h1>
          <p>{config.description}</p>
        </div>
        <div className="inline-actions">
          {resource === "leads" && (
            <LeadCsvActions
              query={query.toString()}
              searchPending={search.trim() !== debounced.trim()}
              onImport={result.refresh}
            />
          )}
          {(!config.adminCreate || admin) && (
            <button
              className="button button-primary"
              onClick={() => setEditing("new")}
            >
              <Plus size={17} aria-hidden /> New {config.singular.toLowerCase()}
            </button>
          )}
        </div>
      </header>
      <section className="card list-card" aria-label={config.plural}>
        <div className="table-tools">
          <label className="search-field">
            <Search size={17} aria-hidden />
            <input
              type="search"
              aria-label={`Search ${config.plural.toLowerCase()}`}
              placeholder={`Search ${config.plural.toLowerCase()}…`}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </label>
          {filters.map((filter) => (
            <label key={filter.key} className="filter-field">
              <span>{filter.title}</span>
              <select
                aria-label={filter.title}
                value={params[filter.key] ?? ""}
                onChange={(event) =>
                  updateFilter(filter.key, event.target.value)
                }
              >
                <option value="">
                  {filter.key === "order"
                    ? "Default order"
                    : `All ${filter.title.toLowerCase()}`}
                </option>
                {filter.options.map((option) => (
                  <option key={option} value={option}>
                    {option.includes(" ") ? option : label(option)}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {ownerFilter && admin && (
            <button
              className="button"
              aria-expanded={showOwner}
              onClick={() => setShowOwner(!showOwner)}
            >
              {params.ownerId ? "Owner selected" : "Filter owner"}
            </button>
          )}
        </div>
        {ownerFilter && admin && showOwner && (
          <div className="owner-filter">
            <RecordLookup
              field={{ key: "ownerId", title: "Owner", reference: "users" }}
              value={params.ownerId}
              onChange={(value) => updateFilter("ownerId", value)}
            />
          </div>
        )}
        <StatusPanel
          loading={result.loading}
          error={result.error}
          empty={
            result.data?.items.length === 0
              ? "No records match these filters."
              : undefined
          }
          onRetry={result.refresh}
        />
        {result.data && result.data.items.length > 0 && (
          <DataTable
            columns={[
              ...config.columns.map((column) => column.title),
              ...(resource === "users" || rowAction ? ["Actions"] : []),
            ]}
          >
            {result.data.items.map((item) => (
              <tr key={item.id}>
                {config.columns.map((column, index) => {
                  const value =
                    column.format?.(item) ??
                    (typeof item[column.key] === "string"
                      ? String(item[column.key])
                      : "—");
                  return (
                    <td key={column.key}>
                      {index === 0 && resource !== "users" ? (
                        <Link
                          className="record-link"
                          href={`/${resource}/${item.id}`}
                        >
                          {itemName(item)}
                        </Link>
                      ) : column.badge && value !== "—" ? (
                        <Badge value={value} />
                      ) : (
                        value
                      )}
                    </td>
                  );
                })}
                {resource === "users" && (
                  <td>
                    <div className="inline-actions">
                      <button
                        className="button button-quiet"
                        onClick={() => setEditing(item)}
                      >
                        Edit
                      </button>
                      {item.role !== "ADMIN" && (
                        <button
                          className="button"
                          onClick={() => {
                            setError("");
                            setToggle(item);
                          }}
                        >
                          {item.active ? "Deactivate" : "Activate"}
                        </button>
                      )}
                    </div>
                  </td>
                )}
                {rowAction && <td>{rowAction(item, result.refresh)}</td>}
              </tr>
            ))}
          </DataTable>
        )}
        {result.data && (
          <Pagination
            page={result.data.page}
            limit={result.data.limit}
            total={result.data.total}
            onPage={setPage}
          />
        )}
      </section>
      {editing && (
        <RecordForm
          resource={resource}
          item={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            toast(
              editing === "new"
                ? `${config.singular} created`
                : "Changes saved",
            );
            setEditing(null);
            result.refresh();
          }}
        />
      )}
      {toggle && (
        <Modal
          title={toggle.active ? "Deactivate user" : "Activate user"}
          onClose={() => {
            if (!pending) setToggle(null);
          }}
        >
          <p>
            {toggle.active
              ? "Remove workspace access for"
              : "Restore workspace access for"}{" "}
            {itemName(toggle)}?
          </p>
          {error && (
            <p className="error-banner" role="alert">
              {error}
            </p>
          )}
          <div className="modal-actions">
            <button
              className="button"
              disabled={pending}
              onClick={() => setToggle(null)}
            >
              Cancel
            </button>
            <button
              className="button button-primary"
              disabled={pending}
              onClick={() => void changeUser()}
            >
              {toggle.active ? "Deactivate" : "Activate"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
