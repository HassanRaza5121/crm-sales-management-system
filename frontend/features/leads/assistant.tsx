"use client";

import { Clipboard, Sparkles } from "lucide-react";
import { useId, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/components/auth";
import { FormField, useToast } from "@/components/ui";

interface Draft {
  subject: string;
  body: string;
}
type Action = "summary" | "email-draft";

export function LeadAssistant({ leadId }: { leadId: string }) {
  const fieldId = useId();
  const token = useAuth().session?.token;
  const toast = useToast();
  const [summary, setSummary] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pending, setPending] = useState<Action | null>(null);
  const [error, setError] = useState("");
  const [copyError, setCopyError] = useState("");

  async function generate(action: Action) {
    if (pending) return;
    setPending(action);
    setError("");
    setCopyError("");
    try {
      const path = `/leads/${leadId}/ai/${action}`;
      if (action === "summary") {
        const result = await api<{ summary: string }>(path, {
          token,
          method: "POST",
        });
        setSummary(result.summary);
      } else {
        const result = await api<Draft>(path, { token, method: "POST" });
        setDraft(result);
      }
    } catch {
      setError("The assistant is temporarily unavailable. Try again.");
    } finally {
      setPending(null);
    }
  }

  async function copy() {
    if (!draft) return;
    setCopyError("");
    try {
      await navigator.clipboard.writeText(
        `Subject: ${draft.subject}\n\n${draft.body}`,
      );
      toast("Draft copied");
    } catch {
      setCopyError(
        "Clipboard access failed. You can select and copy the draft text.",
      );
    }
  }

  return (
    <section className="card detail-card assistant-card">
      <div className="section-title">
        <Sparkles size={20} aria-hidden />
        <h2>Sales assistant</h2>
      </div>
      <p className="muted">
        Review AI suggestions before using them. Drafts are for review and
        copying into your email client.
      </p>
      {error && (
        <p className="error-banner" role="alert">
          {error}
        </p>
      )}
      <div className="assistant-columns">
        <div className="assistant-panel">
          <h3>Lead summary</h3>
          <button
            type="button"
            className="button"
            disabled={pending !== null}
            onClick={() => void generate("summary")}
          >
            {pending === "summary"
              ? "Generating…"
              : summary
                ? "Regenerate summary"
                : "Generate summary"}
          </button>
          <div aria-live="polite" aria-busy={pending === "summary"}>
            {summary && <p className="assistant-summary">{summary}</p>}
          </div>
        </div>
        <div className="assistant-panel">
          <h3>Email draft</h3>
          <button
            type="button"
            className="button"
            disabled={pending !== null}
            onClick={() => void generate("email-draft")}
          >
            {pending === "email-draft"
              ? "Drafting…"
              : draft
                ? "Regenerate email draft"
                : "Draft email"}
          </button>
          {draft && (
            <div className="assistant-draft">
              <FormField name={`${fieldId}-subject`} title="Subject">
                <input
                  id={`${fieldId}-subject`}
                  value={draft.subject}
                  maxLength={200}
                  onChange={(event) =>
                    setDraft({ ...draft, subject: event.target.value })
                  }
                />
              </FormField>
              <FormField name={`${fieldId}-message`} title="Message">
                <textarea
                  id={`${fieldId}-message`}
                  value={draft.body}
                  maxLength={4000}
                  onChange={(event) =>
                    setDraft({ ...draft, body: event.target.value })
                  }
                />
              </FormField>
              <button
                type="button"
                className="button"
                onClick={() => void copy()}
              >
                <Clipboard size={16} aria-hidden /> Copy draft
              </button>
              {copyError && (
                <p className="field-error" role="alert">
                  {copyError}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
