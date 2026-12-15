import Link from "next/link";
import { Brand } from "@/components/brand";

export default function NotFound() {
  return (
    <main className="center-screen">
      <div className="card not-found">
        <Brand />
        <h1>Page unavailable</h1>
        <p>Check the address or return to the dashboard.</p>
        <Link href="/dashboard" className="button button-primary">
          Go to dashboard
        </Link>
      </div>
    </main>
  );
}
