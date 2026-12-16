import { dateRange } from "../src/modules/reporting/dashboard";
import { ApiFixture } from "./api-fixture";

describe("dashboard", () => {
  const api = new ApiFixture();
  let admin: Awaited<ReturnType<ApiFixture["createAccount"]>>;
  let rep: typeof admin;
  let other: typeof admin;

  beforeAll(async () => {
    await api.init();
    [admin, rep, other] = await Promise.all([
      api.createAccount("ADMIN"),
      api.createAccount("REP"),
      api.createAccount("REP"),
    ]);
    const first = await api.database.lead.create({
      data: { name: "Dashboard fixture", ownerId: rep.id, status: "CONTACTED" },
    });
    const second = await api.database.lead.create({
      data: { name: "Other fixture", ownerId: other.id, status: "NEW" },
    });
    await api.database.deal.createMany({
      data: [
        {
          title: "Open",
          expectedCloseDate: new Date("2027-01-01"),
          value: "125.50",
          ownerId: rep.id,
          leadId: first.id,
        },
        {
          title: "Won",
          expectedCloseDate: new Date("2027-01-01"),
          value: "243.30",
          ownerId: rep.id,
          leadId: first.id,
          stage: "WON",
          wonAt: new Date("2026-12-15T23:59:59Z"),
        },
        {
          title: "Another rep open",
          expectedCloseDate: new Date("2027-01-01"),
          value: "50.25",
          ownerId: other.id,
          leadId: second.id,
        },
      ],
    });
    await api.database.task.createMany({
      data: [
        {
          title: "Overdue",
          assigneeId: rep.id,
          leadId: first.id,
          dueDate: new Date("2000-01-01"),
        },
        {
          title: "Upcoming",
          assigneeId: rep.id,
          leadId: first.id,
          dueDate: new Date("2099-01-01"),
        },
      ],
    });
  });

  afterAll(async () => {
    if (admin && rep && other) {
      const ids = [admin.id, rep.id, other.id];
      await api.database.task.deleteMany({
        where: { assigneeId: { in: ids } },
      });
      await api.database.deal.deleteMany({ where: { ownerId: { in: ids } } });
      await api.database.lead.deleteMany({ where: { ownerId: { in: ids } } });
      await api.database.user.deleteMany({ where: { id: { in: ids } } });
    }
    await api.app?.close();
  });

  it("uses 30 UTC calendar dates by default", () => {
    expect(dateRange({}, new Date("2026-12-15T23:59:59Z"))).toMatchObject({
      from: "2026-11-16",
      to: "2026-12-15",
    });
  });

  it("aggregates persisted data, filters wins and scopes representative reporting", async () => {
    const http = api.http;
    const query = { from: "2026-12-15", to: "2026-12-15" };
    const personal = await api
      .as(rep, http.get("/dashboard"))
      .query(query)
      .expect(200);
    expect(personal.body).toMatchObject({
      totalLeads: 1,
      leadsByStatus: { NEW: 0, CONTACTED: 1 },
      openDeals: 1,
      openPipelineValue: "125.50",
      wonDealValue: "243.30",
      pendingTasks: 2,
      overdueTasks: 1,
      wonRange: query,
    });
    expect(personal.body).not.toHaveProperty("representatives");
    const company = await api
      .as(admin, http.get("/dashboard"))
      .query(query)
      .expect(200);
    expect(company.body).toMatchObject({
      totalLeads: 2,
      openDeals: 2,
      openPipelineValue: "175.75",
      representatives: expect.arrayContaining([
        expect.objectContaining({ id: rep.id, wonDealValue: "243.30" }),
        expect.objectContaining({ id: other.id, openPipelineValue: "50.25" }),
      ]),
    });
    const excluded = await api
      .as(rep, http.get("/dashboard"))
      .query({ from: "2026-12-16", to: "2026-12-16" })
      .expect(200);
    expect(excluded.body.wonDealValue).toBe("0.00");
    await api
      .as(rep, http.get("/dashboard"))
      .query({ from: "2026-02-30" })
      .expect(400);
    await api
      .as(rep, http.get("/dashboard"))
      .query({ from: "2026-12-15", to: "2026-12-14" })
      .expect(400);
  });
});
