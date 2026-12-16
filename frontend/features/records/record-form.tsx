"use client";

import { useId, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import {
  itemName,
  label,
  message,
  type Page,
  type RecordItem,
  type Resource,
} from "@/lib/crm";
import { resourceConfig, type Field } from "@/lib/resources";
import { useApi, useDebounced } from "@/lib/use-api";
import { useAuth } from "@/components/auth";
import { FormField, Modal } from "@/components/ui";

export function RecordLookup({
  field,
  value = "",
  onChange,
}: {
  field: Field;
  value?: string;
  onChange?: (value: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(value);
  const id = useId();
  const debounced = useDebounced(search);
  const reference = field.reference;
  const path = reference
    ? `/${reference}?limit=50&search=${encodeURIComponent(debounced)}`
    : null;
  const { data, error, loading } = useApi<Page<RecordItem>>(path);
  const { data: current } = useApi<RecordItem>(
    reference && selected ? `/${reference}/${selected}` : null,
  );
  const options =
    data?.items.filter(
      (option) => reference !== "users" || option.active !== false,
    ) ?? [];
  return (
    <div className="lookup">
      <input
        aria-label={`Find ${field.title.toLowerCase()}`}
        placeholder={`Search ${reference}…`}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <FormField name={id} title={field.title}>
        <select
          id={id}
          name={field.key}
          value={selected}
          required={field.required}
          onChange={(event) => {
            setSelected(event.target.value);
            onChange?.(event.target.value);
          }}
        >
          <option value="">{loading ? "Loading choices…" : "Choose…"}</option>
          {selected && !options.some((option) => option.id === selected) && (
            <option value={selected}>
              {current ? itemName(current) : "Current selection"}
            </option>
          )}
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {itemName(option)}
              {option.email ? ` · ${option.email}` : ""}
            </option>
          ))}
        </select>
      </FormField>
      {error && (
        <small className="field-error" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}

export function RecordForm({
  resource,
  item,
  preset,
  onClose,
  onSaved,
}: {
  resource: Resource;
  item?: RecordItem;
  preset?: Partial<RecordItem>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const token = useAuth().session?.token;
  const admin = useAuth().session?.user.role === "ADMIN";
  const config = resourceConfig(resource);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const formId = useId();
  const fields = config.fields.filter(
    (field) => (!field.admin || admin) && !(item && field.key === "password"),
  );
  const defaults = { ...preset, ...item };

  function fieldValue(field: Field): string {
    if (field.key === "password") return "";
    const value = defaults[field.key];
    if (typeof value !== "string") return "";
    if (field.type === "date") return value.slice(0, 10);
    if (field.type === "datetime-local") {
      const date = new Date(value);
      return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 16);
    }
    return value;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const payload: Record<string, string | number | null> = {};
    const form = new FormData(event.currentTarget);
    for (const field of fields) {
      const raw = String(form.get(field.key) ?? "");
      const value = field.type === "password" ? raw : raw.trim();
      if (item && value === fieldValue(field)) continue;
      if (value === "") {
        if (item && field.nullable) payload[field.key] = null;
        continue;
      }
      if (field.type === "number") payload[field.key] = Number(value);
      else if (field.type === "datetime-local")
        payload[field.key] = new Date(value).toISOString();
      else payload[field.key] = value;
    }
    setSaving(true);
    setError("");
    try {
      await api(`/${resource}${item ? `/${item.id}` : ""}`, {
        token,
        method: item ? "PATCH" : "POST",
        body: payload,
      });
      onSaved();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={`${item ? "Edit" : "New"} ${config.singular.toLowerCase()}`}
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      <form onSubmit={submit} className="dialog-form">
        <div className="form-grid">
          {fields.map((field) => {
            const id = `${formId}-${field.key}`;
            const value = fieldValue(field);
            if (field.reference)
              return (
                <RecordLookup key={field.key} field={field} value={value} />
              );
            return (
              <div
                key={field.key}
                className={field.type === "textarea" ? "form-wide" : undefined}
              >
                <FormField name={id} title={field.title}>
                  {field.options ? (
                    <select
                      id={id}
                      name={field.key}
                      defaultValue={value}
                      required={field.required}
                    >
                      <option value="">Choose…</option>
                      {field.options.map((option) => (
                        <option key={option} value={option}>
                          {label(option)}
                        </option>
                      ))}
                    </select>
                  ) : field.type === "textarea" ? (
                    <textarea
                      id={id}
                      name={field.key}
                      defaultValue={value}
                      maxLength={field.max}
                      required={field.required}
                    />
                  ) : (
                    <input
                      id={id}
                      name={field.key}
                      type={field.type ?? "text"}
                      defaultValue={value}
                      required={field.required}
                      maxLength={field.max}
                      minLength={field.type === "password" ? 12 : undefined}
                      min={field.type === "number" ? 0 : undefined}
                      step={field.type === "number" ? "0.01" : undefined}
                      autoComplete={
                        field.type === "password" ? "new-password" : undefined
                      }
                    />
                  )}
                </FormField>
              </div>
            );
          })}
        </div>
        {error && (
          <p className="error-banner" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="button"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="button button-primary"
            disabled={saving}
          >
            {saving
              ? "Saving…"
              : item
                ? "Save changes"
                : `Create ${config.singular.toLowerCase()}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
