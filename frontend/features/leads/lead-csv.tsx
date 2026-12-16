"use client";

import { Download, Upload } from "lucide-react";
import { useState } from "react";
import { api, apiText } from "@/lib/api";
import { message } from "@/lib/crm";
import { useAuth } from "@/components/auth";
import { Modal, useToast } from "@/components/ui";

interface ImportResult {
  valid: number;
  created: number;
  errors: { record: number; message: string }[];
}

function downloadCsv(name: string, csv: string) {
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function LeadCsvActions({
  query,
  searchPending,
  onImport,
}: {
  query: string;
  searchPending: boolean;
  onImport: () => void;
}) {
  const token = useAuth().session?.token;
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [csv, setCsv] = useState("");
  const [result, setResult] = useState<ImportResult>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function choose(file?: File) {
    setCsv("");
    setResult(undefined);
    setError("");
    if (!file) return;
    if (file.size > 45000) {
      setError("Choose a CSV file under 45 KB.");
      return;
    }
    setBusy(true);
    try {
      setCsv(await file.text());
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  async function importCsv(preview: boolean) {
    setError("");
    setBusy(true);
    if (preview) setResult(undefined);
    try {
      const report = await api<ImportResult>("/lead-csv", {
        token,
        method: "POST",
        body: { csv, preview },
      });
      setResult(report);
      if (report.created) {
        toast(
          `Imported ${report.created} ${report.created === 1 ? "lead" : "leads"}`,
        );
        setOpen(false);
        onImport();
      }
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  async function exportCsv() {
    setError("");
    setBusy(true);
    try {
      downloadCsv(
        "relay-leads.csv",
        await apiText(`/lead-csv?${query}`, { token }),
      );
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="button"
        disabled={busy}
        onClick={() => {
          setCsv("");
          setResult(undefined);
          setError("");
          setOpen(true);
        }}
      >
        <Upload size={16} aria-hidden /> Import CSV
      </button>
      <button
        type="button"
        className="button"
        disabled={busy || searchPending}
        onClick={() => void exportCsv()}
      >
        <Download size={16} aria-hidden /> Export CSV
      </button>
      {!open && error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      {open && (
        <Modal
          title="Import leads from CSV"
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <div className="feature-stack">
            <p>
              Validate up to 200 rows before importing. New leads are assigned
              to you.
            </p>
            <button
              type="button"
              className="button"
              onClick={() =>
                downloadCsv(
                  "relay-lead-template.csv",
                  "name,email,phone,source,status,priority,notes\r\n",
                )
              }
            >
              Download CSV template
            </button>
            <label>
              CSV file
              <input
                type="file"
                accept=".csv,text/csv"
                disabled={busy}
                onChange={(event) =>
                  void choose(event.currentTarget.files?.[0])
                }
              />
            </label>
            {error && (
              <p className="error-banner" role="alert">
                {error}
              </p>
            )}
            {result && (
              <div role="status">
                <p>
                  {result.valid} valid{" "}
                  {result.valid === 1 ? "record" : "records"}
                </p>
                {result.errors.length > 0 && (
                  <ul className="csv-issues">
                    {result.errors.map(({ record, message }, index) => (
                      <li key={index}>
                        Record {record} · {message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div className="inline-actions">
              <button
                type="button"
                className="button"
                disabled={!csv || busy}
                onClick={() => void importCsv(true)}
              >
                Validate file
              </button>
              <button
                type="button"
                className="button button-primary"
                disabled={busy || !result?.valid || result.errors.length > 0}
                onClick={() => void importCsv(false)}
              >
                Import leads
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
