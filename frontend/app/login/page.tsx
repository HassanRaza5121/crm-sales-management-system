"use client";

import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { signInDestination, useAuth } from "@/components/auth";
import { Brand } from "@/components/brand";

export default function LoginPage() {
  const { session, loading, restoreError, retryRestore, login } = useAuth();
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (session) router.replace(signInDestination(window.location.href));
  }, [router, session]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      await login(
        String(fields.get("email")).trim(),
        String(fields.get("password")),
      );
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Sign in failed. Try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-card card">
        <Brand />
        <h1>Sign in to Relay</h1>
        <p>Use the account provided by your workspace administrator.</p>
        {restoreError && (
          <div className="error-banner">
            <p role="alert">We couldn’t check your saved session.</p>
            <button type="button" className="button" onClick={retryRestore}>
              Retry session check
            </button>
          </div>
        )}
        <form onSubmit={submit}>
          <label>
            Email address
            <input
              type="email"
              name="email"
              autoComplete="username"
              maxLength={254}
              required
            />
          </label>
          <label>
            Password
            <span className="password-field">
              <input
                type={visible ? "text" : "password"}
                name="password"
                autoComplete="current-password"
                maxLength={72}
                required
              />
              <button
                type="button"
                className="icon-button"
                aria-label={visible ? "Hide password" : "Show password"}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
          {error && (
            <p className="error-banner" role="alert">
              {error}
            </p>
          )}
          <button
            className="button button-primary"
            disabled={pending || loading || Boolean(session)}
          >
            {pending ? "Signing in…" : "Sign in"}
            <ArrowRight size={17} aria-hidden />
          </button>
        </form>
      </div>
    </main>
  );
}
