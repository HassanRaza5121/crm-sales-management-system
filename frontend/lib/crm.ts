import { ApiError } from "./api";

export const leadStatuses = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "CONVERTED",
  "LOST",
] as const;
export const leadSources = [
  "WEBSITE",
  "REFERRAL",
  "SOCIAL_MEDIA",
  "OTHER",
] as const;
export const priorities = ["LOW", "MEDIUM", "HIGH"] as const;
export const dealStages = [
  "NEW_OPPORTUNITY",
  "IN_DISCUSSION",
  "PROPOSAL",
  "NEGOTIATION",
  "WON",
  "LOST",
] as const;
export const taskStatuses = ["PENDING", "COMPLETED", "CANCELLED"] as const;
export type Resource =
  "leads" | "companies" | "contacts" | "users" | "deals" | "tasks";

export interface RecordItem {
  leadScore?: LeadScore;
  id: string;
  name?: string;
  title?: string;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  industry?: string | null;
  status?: string;
  priority?: string;
  source?: string;
  stage?: string;
  role?: string;
  active?: boolean;
  value?: string;
  dueDate?: string;
  expectedCloseDate?: string;
  createdAt?: string;
  archivedAt?: string | null;
  notes?: string | null;
  description?: string | null;
  ownerId?: string;
  assigneeId?: string;
  owner?: { id: string; name: string };
  assignee?: { id: string; name: string };
  companyId?: string | null;
  contactId?: string | null;
  leadId?: string | null;
  dealId?: string | null;
  company?: RecordItem | null;
  contact?: RecordItem | null;
  leads?: RecordItem[];
  contacts?: RecordItem[];
  deals?: RecordItem[];
  tasks?: RecordItem[];
  activities?: Activity[];
  stageHistory?: StageChange[];
}

export interface Activity {
  id: string;
  note: string;
  createdAt: string;
  author?: { name: string };
}

export interface StageChange {
  id: string;
  fromStage: string;
  toStage: string;
  createdAt: string;
  actor: { name: string };
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export function label(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word.slice(0, 1).toUpperCase() + word.slice(1))
    .join(" ");
}

export function itemName(item: RecordItem): string {
  return item.name ?? item.title ?? "Record";
}

export function message(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : "Something went wrong. Please try again.";
}

export function localDate(value?: string): string {
  return value
    ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
        new Date(value),
      )
    : "—";
}

export function localDateTime(value?: string): string {
  return value
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "—";
}

export function calendarDate(value?: string): string {
  return value
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(new Date(value))
    : "—";
}

export function money(value: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(Number(value));
}

export interface LeadScore {
  score: number;
  factors: { reason: string; points: number }[];
}
