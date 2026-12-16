import { randomUUID } from "node:crypto";
import {
  DealStage,
  LeadStatus,
  Prisma,
  Priority,
  Source,
} from "@prisma/client";

const firstNames =
  "Amina Noah Maya Omar Elena Ravi Zoe Yusuf Clara Ethan Sofia Kiran Diego Nora Lucas Amara Ben Hana Jonah Zara".split(
    " ",
  );
const lastNames =
  "Khan Patel Garcia Brooks Reed Ahmed Kim Singh Flores Bennett Park Diaz Martin Shah Collins".split(
    " ",
  );
const brands =
  "Alder Beacon Copper Dune Ember Fern Grove Harbor Indigo Jasper Kite Laurel Maple Northstar Olive Pearl Quartz Ridge Solstice Tide".split(
    " ",
  );
const sectors = [
  ["Freight", "Logistics", "dispatch coordination"],
  ["Studios", "Design", "client onboarding"],
  ["Learning", "Education", "enrollment tracking"],
  ["Supply", "Wholesale", "quote approvals"],
  ["Advisory", "Consulting", "account handoffs"],
  ["Builders", "Construction", "project scheduling"],
  ["Markets", "Retail", "store reporting"],
];
const services = [
  "Team onboarding",
  "Annual subscription",
  "Data migration",
  "Reporting setup",
  "Workflow integration",
];
const pipeline: DealStage[] = [
  "NEW_OPPORTUNITY",
  "IN_DISCUSSION",
  "PROPOSAL",
  "NEGOTIATION",
  "WON",
];
const stages: DealStage[] = [
  "NEW_OPPORTUNITY",
  "IN_DISCUSSION",
  "PROPOSAL",
  "NEGOTIATION",
  "WON",
  "LOST",
  "IN_DISCUSSION",
  "PROPOSAL",
  "WON",
  "NEGOTIATION",
  "WON",
];
const day = 86_400_000;
const sampleId = "b47e1d80-2594-4e0d-917d-47fb20645ec5";

// One batch per workspace. Keep edits and archives intact on later seed runs.
export async function seedSalesSample(
  tx: Prisma.TransactionClient,
  owners: string[],
): Promise<void> {
  if (
    !owners.length ||
    (await tx.company.findUnique({ where: { id: sampleId } }))
  )
    return;
  const count = 100 - (await tx.lead.count({ where: { archivedAt: null } }));
  if (count <= 0) return;

  const now = Date.now();
  const companies: Prisma.CompanyCreateManyInput[] = [];
  const contacts: Prisma.ContactCreateManyInput[] = [];
  const leads: Prisma.LeadCreateManyInput[] = [];
  const deals: Prisma.DealCreateManyInput[] = [];
  const tasks: Prisma.TaskCreateManyInput[] = [];
  const activities: Prisma.ActivityCreateManyInput[] = [];
  const history: Prisma.DealStageHistoryCreateManyInput[] = [];

  for (let i = 0; i < count; i++) {
    const ownerId = owners[i % owners.length];
    const brand = brands[i % brands.length];
    const [suffix, industry, need] = sectors[i % sectors.length];
    const companyId = i === 0 ? sampleId : randomUUID();
    const contactId = randomUUID();
    const leadId = randomUUID();
    const name =
      firstNames[i % firstNames.length] +
      " " +
      lastNames[(i * 7 + Math.floor(i / 20)) % lastNames.length];
    const domain = (brand + suffix).toLowerCase() + ".example.test";
    const email = name.split(" ")[0].toLowerCase() + "@" + domain;
    const phone = i % 4 ? "+1 202 555 01" + String(i).padStart(2, "0") : null;
    const source = Object.values(Source)[(i * 3 + Math.floor(i / 5)) % 4];
    const priority = Object.values(Priority)[(i + Math.floor(i / 7)) % 3];
    const seats = 4 + ((i * 17) % 47);
    const notes =
      `Looking to improve ${need} for a team of ${seats}. ` +
      [
        "Requested pricing for an annual plan.",
        "Interested in a short pilot.",
        "Needs a quote before the next budget review.",
        "Asked about importing existing spreadsheets.",
        "Wants a walkthrough with operations.",
      ][i % 5];
    const hasDeal = i % 5 < 3;
    const stage = stages[i % stages.length];
    const closed = stage === "WON" || stage === "LOST";
    let status: LeadStatus = i % 5 === 3 ? "CONTACTED" : "NEW";
    if (hasDeal)
      status =
        stage === "WON" ? "CONVERTED" : stage === "LOST" ? "LOST" : "QUALIFIED";
    const age = hasDeal
      ? closed
        ? 18 + ((i * 13) % 41)
        : 7 + ((i * 13) % 21)
      : 1 + ((i * 11) % 19);
    const createdAt = new Date(now - age * day - i * 340000);
    const dated = (days: number): Date =>
      new Date(createdAt.getTime() + days * day);
    companies.push({
      id: companyId,
      name: brand + " " + suffix,
      industry,
      website: "https://" + domain,
      createdAt,
    });
    contacts.push({ id: contactId, name, phone, email, companyId, createdAt });
    leads.push({
      id: leadId,
      name,
      phone,
      email,
      companyId,
      contactId,
      ownerId,
      notes,
      source,
      priority,
      status,
      createdAt,
    });
    if (status === "NEW") continue;

    activities.push({
      leadId,
      authorId: ownerId,
      note: `Discussed ${need}. Sent a product overview for ${seats} users.`,
      createdAt: dated(0.5),
    });
    if (!hasDeal) {
      tasks.push({
        leadId,
        assigneeId: ownerId,
        title: "Schedule a walkthrough with " + brand,
        dueDate: dated(age + (i % 9) - 2),
        createdAt: dated(0.5),
      });
      continue;
    }
    const dealId = randomUUID();
    const value = seats * (90 + (i % 7) * 35) + 450;
    const path =
      stage === "LOST"
        ? [...pipeline.slice(0, 3), stage]
        : pipeline.slice(0, pipeline.indexOf(stage) + 1);
    const changedAt = (step: number): Date =>
      dated(2 + step * (closed ? 3 : 1.5));
    const lastChange = changedAt(path.length - 1);
    deals.push({
      id: dealId,
      title:
        brand +
        " " +
        suffix +
        " · " +
        services[(i * 3 + Math.floor(i / 5)) % 5],
      leadId,
      ownerId,
      companyId,
      contactId,
      value,
      stage,
      createdAt: dated(2),
      updatedAt: lastChange,
      expectedCloseDate: closed ? dated(16) : dated(age + 3 + ((i * 7) % 31)),
      wonAt: stage === "WON" ? lastChange : null,
    });
    for (let step = 1; step < path.length; step++) {
      history.push({
        dealId,
        actorId: ownerId,
        fromStage: path[step - 1],
        toStage: path[step],
        createdAt: changedAt(step),
      });
    }
    tasks.push({
      leadId,
      assigneeId: ownerId,
      title: "Follow up with qualified lead",
      createdAt: dated(1),
      dueDate: dated(3),
      status: "COMPLETED",
      updatedAt: dated(2),
      automationKey: "lead-qualified:" + leadId,
    });
    if (path.includes("PROPOSAL")) {
      tasks.push({
        dealId,
        assigneeId: ownerId,
        title: "Follow up on the proposal",
        createdAt: changedAt(2),
        dueDate: dated(closed ? 11 : 8),
        status: stage === "PROPOSAL" ? "PENDING" : "COMPLETED",
        updatedAt: lastChange,
        automationKey: "deal-proposal:" + dealId,
      });
    }
    if (!closed && stage !== "PROPOSAL") {
      const title =
        stage === "NEGOTIATION"
          ? "Review contract terms"
          : stage === "IN_DISCUSSION"
            ? "Prepare pricing options"
            : "Confirm project scope";
      tasks.push({
        dealId,
        assigneeId: ownerId,
        title: title + " with " + brand,
        dueDate: dated(age + 1 + (i % 10)),
        createdAt: lastChange,
      });
    }
    if (closed)
      activities.push({
        dealId,
        authorId: ownerId,
        createdAt: lastChange,
        note:
          stage === "WON"
            ? "Agreement signed. Introduced the implementation team."
            : "Budget postponed. Close this opportunity for now.",
      });
  }
  await tx.company.createMany({ data: companies });
  await tx.contact.createMany({ data: contacts });
  await tx.lead.createMany({ data: leads });
  await tx.deal.createMany({ data: deals });
  await tx.dealStageHistory.createMany({ data: history });
  await tx.task.createMany({ data: tasks });
  await tx.activity.createMany({ data: activities });
}
