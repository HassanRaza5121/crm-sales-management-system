import { ApiFixture } from "./api-fixture";

describe("lead qualification automation", () => {
  const api = new ApiFixture();
  let rep: Awaited<ReturnType<ApiFixture["createAccount"]>>;

  beforeAll(async () => {
    await api.init();
    rep = await api.createAccount("REP");
  });

  afterAll(async () => {
    if (rep) {
      await api.database.task.deleteMany({ where: { assigneeId: rep.id } });
      await api.database.lead.deleteMany({ where: { ownerId: rep.id } });
      await api.database.user.delete({ where: { id: rep.id } });
    }
    await api.app?.close();
  });

  it("creates exactly one task despite concurrent requests and later requalification", async () => {
    const http = api.http;
    const response = await api
      .as(rep, http.post("/leads"))
      .send({ name: "Automation fixture" })
      .expect(201);
    const id = response.body.id as string;
    const path = `/leads/${id}`;
    await api
      .as(rep, http.patch(path))
      .send({ status: "CONTACTED" })
      .expect(200);
    expect(await api.database.task.count({ where: { leadId: id } })).toBe(0);
    const before = Date.now();
    await Promise.all([
      api.as(rep, http.patch(path)).send({ status: "QUALIFIED" }).expect(200),
      api.as(rep, http.patch(path)).send({ status: "QUALIFIED" }).expect(200),
    ]);
    await api
      .as(rep, http.patch(path))
      .send({ status: "CONTACTED" })
      .expect(200);
    await api
      .as(rep, http.patch(path))
      .send({ status: "QUALIFIED" })
      .expect(200);
    const tasks = await api.database.task.findMany({ where: { leadId: id } });
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({
      assigneeId: rep.id,
      status: "PENDING",
      automationKey: `lead-qualified:${id}`,
    });
    expect(tasks[0].dueDate.getTime()).toBeGreaterThanOrEqual(
      before + 2 * 86_400_000,
    );
  });

  it("schedules an initially qualified lead", async () => {
    const response = await api
      .as(rep, api.http.post("/leads"))
      .send({ name: "Already qualified", status: "QUALIFIED" })
      .expect(201);
    expect(
      await api.database.task.count({
        where: {
          automationKey: `lead-qualified:${response.body.id as string}`,
        },
      }),
    ).toBe(1);
  });
});
