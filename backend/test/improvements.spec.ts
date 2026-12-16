import { randomUUID } from "node:crypto";
import { scoreLead } from "../src/modules/leads/lead-score";
import { ApiFixture } from "./api-fixture";

describe("workspace improvements", () => {
  const api = new ApiFixture();
  let owner: Awaited<ReturnType<ApiFixture["createAccount"]>>;
  let observer: typeof owner;
  let admin: typeof owner;
  const email = `${randomUUID()}@example.test`;

  beforeAll(async () => {
    await api.init();
    [owner, observer, admin] = await Promise.all([
      api.createAccount("REP"),
      api.createAccount("REP"),
      api.createAccount("ADMIN"),
    ]);
  });

  afterAll(async () => {
    if (owner && observer && admin) {
      const ownerId = { in: [owner.id, observer.id, admin.id] };
      await api.database.task.deleteMany({ where: { assigneeId: ownerId } });
      await api.database.deal.deleteMany({ where: { ownerId } });
      await api.database.lead.deleteMany({ where: { ownerId } });
      await api.database.user.deleteMany({ where: { id: ownerId } });
    }
    await api.app?.close();
  });

  it("validates CSV atomically, imports quoted records and scopes exports", async () => {
    const headers = "name,email,status,priority,notes\r\n";
    const csv =
      headers +
      `"Avery, Example",${email},qualified,high,"Line one\nLine two"\r\n`;
    const invalid = await api
      .as(owner, api.http.post("/lead-csv"))
      .send({
        csv: csv + "Broken,invalid-email,other,high,Oops\r\n",
        preview: false,
      })
      .expect(200);
    expect(invalid.body.created).toBe(0);
    expect(invalid.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ record: 3 })]),
    );
    expect(
      await api.database.lead.count({ where: { ownerId: owner.id } }),
    ).toBe(0);

    const preview = await api
      .as(owner, api.http.post("/lead-csv"))
      .send({ csv })
      .expect(200);
    expect(preview.body).toEqual({ valid: 1, created: 0, errors: [] });
    const imported = await api
      .as(owner, api.http.post("/lead-csv"))
      .send({ csv, preview: false })
      .expect(200);
    expect(imported.body).toEqual({ valid: 1, created: 1, errors: [] });
    const lead = await api.database.lead.findFirstOrThrow({
      where: { ownerId: owner.id, email },
    });
    expect(lead).toMatchObject({
      name: "Avery, Example",
      status: "QUALIFIED",
      notes: "Line one\nLine two",
    });
    expect(await api.database.task.count({ where: { leadId: lead.id } })).toBe(
      1,
    );
    const duplicate = await api
      .as(owner, api.http.post("/lead-csv"))
      .send({ csv, preview: false })
      .expect(200);
    expect(duplicate.body.created).toBe(0);
    const scored = await api
      .as(owner, api.http.get(`/leads/${lead.id}`))
      .expect(200);
    expect(scored.body.leadScore.score).toBe(70);

    await api
      .as(owner, api.http.post("/leads"))
      .send({ name: "=2+2" })
      .expect(201);
    const exported = await api
      .as(owner, api.http.get("/lead-csv"))
      .expect(200)
      .expect("Content-Type", /text\/csv/);
    expect(exported.text).toContain(email);
    expect(exported.text).toContain('"\'=2+2"');
    const scoped = await api
      .as(observer, api.http.get("/lead-csv"))
      .expect(200);
    expect(scoped.text).toBe(
      headers.replace(",status", ",phone,source,status"),
    );
  });

  it("sends assignment notifications only to the assignee", async () => {
    const created = await api
      .as(admin, api.http.post("/leads"))
      .send({ name: "Assigned fixture", ownerId: observer.id })
      .expect(201);
    const inbox = await api
      .as(observer, api.http.get("/notifications"))
      .expect(200);
    expect(inbox.body.items).toEqual([
      expect.objectContaining({
        kind: "LEAD_ASSIGNED",
        recordId: created.body.id,
      }),
    ]);
    const other = await api
      .as(owner, api.http.get("/notifications"))
      .expect(200);
    expect(other.body.items).toEqual([]);
  });

  it("groups leads and won deals by UTC week and scopes the result", async () => {
    const lead = await api.database.lead.create({
      data: {
        ownerId: owner.id,
        name: "Historical fixture",
        createdAt: new Date("2025-01-06T23:00:00.000Z"),
      },
    });
    await api.database.deal.create({
      data: {
        ownerId: owner.id,
        leadId: lead.id,
        title: "Historical deal",
        value: "435.42",
        expectedCloseDate: new Date("2025-01-06"),
        stage: "WON",
        wonAt: new Date("2025-01-06T23:55:00.000Z"),
      },
    });
    const path = "/dashboard/trends?from=2025-01-06&to=2025-01-19";
    const personal = await api.as(owner, api.http.get(path)).expect(200);
    expect(personal.body).toEqual([
      { week: "2025-01-06", leads: 1, wonDeals: 1, wonValue: "435.42" },
      { week: "2025-01-13", leads: 0, wonDeals: 0, wonValue: "0.00" },
    ]);
    const other = await api.as(observer, api.http.get(path)).expect(200);
    expect(other.body[0]).toMatchObject({ leads: 0, wonDeals: 0 });
  });

  it("assigns zero to lost leads and keeps reachable scores at 100", () => {
    const lead = {
      status: "CONVERTED",
      priority: "HIGH",
      email: "example@example.test",
      phone: "123",
      companyId: "company",
    } as const;
    expect(scoreLead(lead).score).toBe(100);
    expect(scoreLead({ ...lead, status: "LOST" }).score).toBe(0);
  });
});
