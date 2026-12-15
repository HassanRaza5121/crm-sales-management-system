import { randomUUID } from "node:crypto";
import { ApiFixture } from "./api-fixture";

describe("company and contact directory", () => {
  const api = new ApiFixture();
  let admin: Awaited<ReturnType<ApiFixture["createAccount"]>>;
  let rep: typeof admin;
  let other: typeof admin;
  let companyId: string;
  let contactId: string;

  beforeAll(async () => {
    await api.init();
    [admin, rep, other] = await Promise.all([
      api.createAccount("ADMIN"),
      api.createAccount("REP"),
      api.createAccount("REP"),
    ]);
  });

  afterAll(async () => {
    if (admin && rep && other) {
      const ids = [admin.id, rep.id, other.id];
      await api.database.lead.deleteMany({ where: { ownerId: { in: ids } } });
      if (contactId)
        await api.database.contact.delete({ where: { id: contactId } });
      if (companyId)
        await api.database.company.delete({ where: { id: companyId } });
      await api.database.user.deleteMany({ where: { id: { in: ids } } });
    }
    await api.app?.close();
  });

  it("validates links and scopes directory details and updates", async () => {
    const http = api.http;
    const company = await api
      .as(admin, http.post("/companies"))
      .send({ name: "Orchard Test Company" })
      .expect(201);
    companyId = company.body.id as string;
    await api
      .as(rep, http.post("/companies"))
      .send({ name: "Unauthorized" })
      .expect(403);
    await api
      .as(admin, http.post("/contacts"))
      .send({ name: "Broken Link", companyId: randomUUID() })
      .expect(400);
    const contact = await api
      .as(admin, http.post("/contacts"))
      .send({ name: "Casey Test", companyId })
      .expect(201);
    contactId = contact.body.id as string;
    await api.as(rep, http.get(`/contacts/${contactId}`)).expect(404);
    await api
      .as(rep, http.post("/leads"))
      .send({ name: "Unavailable directory", contactId })
      .expect(400);
    const lead = await api
      .as(admin, http.post("/leads"))
      .send({ name: "Owned lead", companyId, contactId, ownerId: rep.id })
      .expect(201);
    await api
      .as(admin, http.post("/leads"))
      .send({ name: "Other lead", companyId, contactId, ownerId: other.id })
      .expect(201);
    const visible = await api
      .as(rep, http.get(`/companies/${companyId}`))
      .expect(200);
    expect(visible.body.leads).toEqual([
      { id: lead.body.id, name: "Owned lead" },
    ]);
    await api
      .as(rep, http.patch(`/contacts/${contactId}`))
      .send({ name: "Casey Updated", companyId: null })
      .expect(200);
    await api.as(admin, http.delete(`/contacts/${contactId}`)).expect(204);
    await api.as(rep, http.get(`/contacts/${contactId}`)).expect(404);
    await api.as(admin, http.delete(`/companies/${companyId}`)).expect(204);
    await api.as(admin, http.get(`/companies/${companyId}`)).expect(404);
  });
});
