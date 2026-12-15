"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth";
import { useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { message } from "@/lib/crm";

export default function AccountSettings() {
  const { session, logout } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const currentPassword = String(fields.get("currentPassword"));
    const newPassword = String(fields.get("newPassword"));
    if (newPassword !== String(fields.get("confirmPassword"))) {
      setError("The new passwords must match.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      await api("/auth/password", {
        token: session?.token,
        method: "POST",
        body: { currentPassword, newPassword },
      });
      toast("Password updated. Sign in with your new password.");
      logout();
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
          <h1>Account settings</h1>
          <p>{session?.user.email}</p>
        </div>
      </header>
      <section className="card detail-section feature-section settings-card">
        <h2>Change password</h2>
        <form
          className="feature-stack"
          onSubmit={(event) => void changePassword(event)}
        >
          <label>
            Current password
            <input
              required
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              maxLength={72}
            />
          </label>
          <label>
            New password
            <input
              required
              name="newPassword"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={72}
            />
          </label>
          <label>
            Confirm new password
            <input
              required
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={72}
            />
          </label>
          {error && (
            <p className="error-banner" role="alert">
              {error}
            </p>
          )}
          <div className="inline-actions">
            <button className="button button-primary" disabled={busy}>
              Update password
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
