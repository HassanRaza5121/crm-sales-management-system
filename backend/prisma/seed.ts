import {
  DealStage,
  LeadStatus,
  PrismaClient,
  Role,
  Source,
} from "@prisma/client";
import { hash } from "bcrypt";
import { seedSalesSample } from "./sales-sample";

const database = new PrismaClient();

function password(name: string): string {
  const value = process.env[name];
  if (!value || value.length < 12 || Buffer.byteLength(value) > 72) {
    throw new Error(
      `${name} must have at least 12 characters and at most 72 bytes`,
    );
  }
  return value;
}

async function seed(): Promise<void> {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new Error("Set a valid SEED_ADMIN_EMAIL");
  if (["alex@example.test", "sam@example.test"].includes(email))
    throw new Error("Use a distinct admin email");
  const adminOnly = process.argv.includes("--admin-only");
  const adminHash = await hash(password("SEED_ADMIN_PASSWORD"), 12);
  const repHash = adminOnly
    ? null
    : await hash(password("SEED_REP_PASSWORD"), 12);

  await database.$transaction(async (tx) => {
    if (adminOnly && (await tx.user.count({ where: { role: Role.ADMIN } })) > 0)
      return;
    await tx.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        name: adminOnly ? "Administrator" : "Demo Administrator",
        passwordHash: adminHash,
        role: Role.ADMIN,
      },
    });
    if (repHash === null) return;
    const [alex, sam] = await Promise.all(
      [
        { name: "Alex Rivera", email: "alex@example.test" },
        { name: "Sam Chen", email: "sam@example.test" },
      ].map((user) =>
        tx.user.upsert({
          where: { email: user.email },
          update: {},
          create: { ...user, passwordHash: repHash },
        }),
      ),
    );
    const company = await tx.company.upsert({
      where: { id: "b28c54b5-572c-4930-b957-25ef5e2eeff1" },
      update: {},
      create: {
        id: "b28c54b5-572c-4930-b957-25ef5e2eeff1",
        name: "Juniper Workshop",
        industry: "Design",
      },
    });
    const contact = await tx.contact.upsert({
      where: { id: "a00af531-516b-42cd-bebf-69d5b9c84e66" },
      update: {},
      create: {
        id: "a00af531-516b-42cd-bebf-69d5b9c84e66",
        name: "Taylor Morgan",
        companyId: company.id,
      },
    });
    const lead = await tx.lead.upsert({
      where: { id: "41c029ae-a786-43bb-9437-6fbd97df1f5a" },
      update: {},
      create: {
        id: "41c029ae-a786-43bb-9437-6fbd97df1f5a",
        name: "Taylor Morgan",
        email: "taylor@example.test",
        source: Source.REFERRAL,
        status: LeadStatus.CONTACTED,
        notes: "Asked about onboarding for a five-person team.",
        ownerId: alex.id,
        companyId: company.id,
        contactId: contact.id,
      },
    });
    await tx.lead.upsert({
      where: { id: "e0730c75-806f-44ff-965b-a2eebc466e30" },
      update: {},
      create: {
        id: "e0730c75-806f-44ff-965b-a2eebc466e30",
        name: "Jordan Lee",
        source: Source.WEBSITE,
        ownerId: sam.id,
      },
    });
    const deal = await tx.deal.upsert({
      where: { id: "71cb8476-6d91-4e86-8a79-e06e8247cb43" },
      update: {},
      create: {
        id: "71cb8476-6d91-4e86-8a79-e06e8247cb43",
        title: "Juniper onboarding",
        value: 4800,
        expectedCloseDate: new Date(Date.now() + 21 * 86_400_000),
        stage: DealStage.IN_DISCUSSION,
        leadId: lead.id,
        ownerId: alex.id,
        companyId: company.id,
        contactId: contact.id,
      },
    });
    await tx.task.upsert({
      where: { id: "4c16fcad-5717-41ca-a204-e3881eee2ed8" },
      update: {},
      create: {
        id: "4c16fcad-5717-41ca-a204-e3881eee2ed8",
        title: "Confirm onboarding requirements",
        dueDate: new Date(Date.now() + 86_400_000),
        assigneeId: alex.id,
        leadId: lead.id,
        dealId: deal.id,
      },
    });
    const owners = [alex, sam]
      .filter((user) => user.active)
      .map((user) => user.id);
    await seedSalesSample(tx, owners);
  });
}

void seed()
  .catch((error: unknown) => {
    console.error(
      error instanceof Error &&
        !(error instanceof TypeError) &&
        error.name === "Error"
        ? error.message
        : "Database seed failed",
    );
    process.exitCode = 1;
  })
  .finally(() => database.$disconnect());
