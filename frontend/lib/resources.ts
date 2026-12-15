import {
  calendarDate,
  localDateTime,
  money,
  leadSources,
  leadStatuses,
  priorities,
  type RecordItem,
  type Resource,
} from "./crm";

export interface Field {
  key: keyof RecordItem | "password";
  title: string;
  type?:
    | "email"
    | "tel"
    | "url"
    | "password"
    | "textarea"
    | "number"
    | "date"
    | "datetime-local";
  options?: readonly string[];
  reference?: Resource;
  required?: boolean;
  nullable?: boolean;
  admin?: boolean;
  max?: number;
}
interface Column {
  key: keyof RecordItem;
  title: string;
  badge?: boolean;
  format?: (item: RecordItem) => string;
}
interface ResourceConfig {
  singular: string;
  plural: string;
  description: string;
  columns: Column[];
  fields: Field[];
  adminCreate?: boolean;
  archive?: "admin" | "all";
}
const name: Field = { key: "name", title: "Name", required: true, max: 120 };
const email: Field = {
  key: "email",
  title: "Email",
  type: "email",
  nullable: true,
  max: 254,
};
const phone: Field = {
  key: "phone",
  title: "Phone",
  type: "tel",
  nullable: true,
  max: 40,
};
const company: Field = {
  key: "companyId",
  title: "Company",
  reference: "companies",
  nullable: true,
};
const contact: Field = {
  key: "contactId",
  title: "Contact",
  reference: "contacts",
  nullable: true,
};
const owner: Field = {
  key: "ownerId",
  title: "Owner",
  reference: "users",
  admin: true,
};

export const resources: Record<Resource, ResourceConfig> = {
  deals: {
    singular: "Deal",
    plural: "Deals",
    description:
      "Track sales opportunities and move them through the pipeline.",
    columns: [
      { key: "title", title: "Opportunity" },
      { key: "stage", title: "Stage", badge: true },
      {
        key: "owner",
        title: "Owner",
        format: ({ owner }) => owner?.name ?? "—",
      },
      {
        key: "value",
        title: "Value",
        format: ({ value }) => money(value ?? "0"),
      },
      {
        key: "expectedCloseDate",
        title: "Expected close",
        format: ({ expectedCloseDate }) => calendarDate(expectedCloseDate),
      },
    ],
    fields: [
      { key: "title", title: "Title", required: true, max: 160 },
      {
        key: "value",
        title: "Estimated value (USD)",
        type: "number",
        required: true,
      },
      {
        key: "expectedCloseDate",
        title: "Expected close date",
        type: "date",
        required: true,
      },
      { key: "leadId", title: "Lead", reference: "leads", required: true },
      owner,
      company,
      contact,
    ],
    archive: "all",
  },
  tasks: {
    singular: "Task",
    plural: "Tasks",
    description: "Plan follow-ups and check which tasks need attention.",
    columns: [
      { key: "title", title: "Task" },
      {
        key: "assignee",
        title: "Assignee",
        format: ({ assignee }) => assignee?.name ?? "—",
      },
      { key: "status", title: "Status", badge: true },
      {
        key: "dueDate",
        title: "Due date",
        format: ({ dueDate }) => localDateTime(dueDate),
      },
    ],
    fields: [
      { key: "title", title: "Title", required: true, max: 160 },
      {
        key: "dueDate",
        title: "Due date and time",
        type: "datetime-local",
        required: true,
      },
      { key: "assigneeId", title: "Assignee", reference: "users", admin: true },
      { key: "leadId", title: "Lead", reference: "leads", nullable: true },
      contact,
      { key: "dealId", title: "Deal", reference: "deals", nullable: true },
      {
        key: "description",
        title: "Description",
        type: "textarea",
        nullable: true,
        max: 5000,
      },
    ],
    archive: "all",
  },
  leads: {
    singular: "Lead",
    plural: "Leads",
    description: "Track prospects and their next steps.",
    columns: [
      { key: "name", title: "Name" },
      {
        key: "owner",
        title: "Owner",
        format: ({ owner }) => owner?.name ?? "—",
      },
      { key: "status", title: "Status", badge: true },
      { key: "priority", title: "Priority", badge: true },
      {
        key: "source",
        title: "Source",
        format: ({ source }) =>
          source?.toLowerCase().replaceAll("_", " ") ?? "—",
      },
      {
        key: "createdAt",
        title: "Created",
        format: ({ createdAt }) => calendarDate(createdAt),
      },
    ],
    fields: [
      name,
      email,
      phone,
      { key: "status", title: "Status", options: leadStatuses },
      { key: "source", title: "Source", options: leadSources },
      { key: "priority", title: "Priority", options: priorities },
      owner,
      company,
      contact,
      {
        key: "notes",
        title: "Notes",
        type: "textarea",
        nullable: true,
        max: 5000,
      },
    ],
    archive: "all",
  },
  companies: {
    singular: "Company",
    plural: "Companies",
    description: "Manage organizations associated with your sales records.",
    columns: [
      { key: "name", title: "Name" },
      { key: "industry", title: "Industry" },
      { key: "website", title: "Website" },
    ],
    fields: [
      { ...name, max: 160 },
      { key: "industry", title: "Industry", nullable: true, max: 120 },
      {
        key: "website",
        title: "Website",
        type: "url",
        nullable: true,
        max: 500,
      },
    ],
    adminCreate: true,
    archive: "admin",
  },
  contacts: {
    singular: "Contact",
    plural: "Contacts",
    description: "Find the people connected to your sales records.",
    columns: [
      { key: "name", title: "Name" },
      { key: "email", title: "Email" },
      { key: "phone", title: "Phone" },
    ],
    fields: [name, email, phone, company],
    adminCreate: true,
    archive: "admin",
  },
  users: {
    singular: "User",
    plural: "Users",
    description: "Manage workspace access for your sales team.",
    columns: [
      { key: "name", title: "Name" },
      { key: "email", title: "Email" },
      {
        key: "role",
        title: "Role",
        format: ({ role }) =>
          role === "ADMIN" ? "Administrator" : "Representative",
      },
      {
        key: "active",
        title: "Access",
        badge: true,
        format: ({ active }) => (active ? "ACTIVE" : "INACTIVE"),
      },
    ],
    fields: [
      name,
      { ...email, required: true, nullable: false },
      {
        key: "password",
        title: "Password",
        type: "password",
        required: true,
        max: 72,
      },
    ],
    adminCreate: true,
  },
};

export function resourceConfig(resource: Resource): ResourceConfig {
  return resources[resource];
}
