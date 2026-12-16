import { randomUUID } from "node:crypto";
import { dueWindow } from "../src/modules/tasks/tasks";
import { ApiFixture } from "./api-fixture";

describe("follow-up tasks and notes", () => {
  const api = new ApiFixture();
  let rep: Awaited<ReturnType<ApiFixture["createAccount"]>>;
  let other: typeof rep;
  let leadId: string;

  beforeAll(async () => {
    await api.init();
    [rep, other] = await Promise.all([
      api.createAccount("REP"),
      api.createAccount("REP"),
    ]);
    const lead = await api.database.lead.create({
      data: { name: "Follow-up fixture", ownerId: rep.id },
    });
    leadId = lead.id;
  });

  afterAll(async () => {
    if (leadId) {
      await api.database.task.deleteMany({ where: { leadId } });
      await api.database.activity.deleteMany({ where: { leadId } });
      await api.database.lead.delete({ where: { id: leadId } });
    }
    if (rep && other)
      await api.database.user.deleteMany({
        where: { id: { in: [rep.id, other.id] } },
      });
    await api.app?.close();
  });

  it("uses the due instant as the boundary between pending task views", () => {
    const now = new Date("2026-12-15T08:00:00.000Z");
    expect(dueWindow("overdue", now)).toEqual({
      status: "PENDING",
      dueDate: { lt: now },
    });
    expect(dueWindow("upcoming", now)).toEqual({
      status: "PENDING",
      dueDate: { gte: now },
    });
  });

  it("validates task associations, separates due views, and scopes task status writes", async () => {
    const http = api.http;
    const input = { title: "Follow up", dueDate: "2000-01-01", leadId };
    await api
      .as(rep, http.post("/tasks"))
      .send({ ...input, leadId: null })
      .expect(400);
    await api
      .as(rep, http.post("/tasks"))
      .send({ ...input, leadId: randomUUID() })
      .expect(400);
    await api.as(other, http.post("/tasks")).send(input).expect(400);
    const overdue = await api
      .as(rep, http.post("/tasks"))
      .send(input)
      .expect(201);
    const taskId = overdue.body.id as string;
    await api
      .as(rep, http.post("/tasks"))
      .send({ ...input, dueDate: "2099-01-01" })
      .expect(201);
    await api
      .as(rep, http.get("/tasks?view=overdue"))
      .expect(200)
      .expect(({ body }) => expect(body.total).toBe(1));
    await api
      .as(rep, http.get("/tasks?view=upcoming"))
      .expect(200)
      .expect(({ body }) => expect(body.total).toBe(1));
    await api
      .as(other, http.patch(`/tasks/${taskId}/status`))
      .send({ status: "COMPLETED" })
      .expect(404);
    await api
      .as(rep, http.patch(`/tasks/${taskId}`))
      .send({ leadId: null })
      .expect(400);
    await api
      .as(rep, http.patch(`/tasks/${taskId}/status`))
      .send({ status: "COMPLETED" })
      .expect(200);
    await api
      .as(rep, http.get("/tasks?view=overdue"))
      .expect(200)
      .expect(({ body }) => expect(body.total).toBe(0));
  });

  it("only lets a user add or list activity on an accessible parent", async () => {
    const http = api.http;
    await api
      .as(other, http.post(`/leads/${leadId}/activities`))
      .send({ note: "Forbidden" })
      .expect(404);
    await api
      .as(rep, http.post(`/leads/${leadId}/activities`))
      .send({ note: "Booked a review" })
      .expect(201);
    await api
      .as(rep, http.get(`/leads/${leadId}/activities`))
      .expect(200)
      .expect(({ body }) =>
        expect(body.items[0]).toMatchObject({
          authorId: rep.id,
          note: "Booked a review",
        }),
      );
    await api.as(other, http.get(`/leads/${leadId}/activities`)).expect(404);
  });
});
