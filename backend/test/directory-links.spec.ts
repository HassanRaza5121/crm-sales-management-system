import { ApiFixture } from "./api-fixture";

describe("sales record directory links", () => {
  const api = new ApiFixture();
  let admin: Awaited<ReturnType<ApiFixture["createAccount"]>>;
  const companyIds: string[] = [];

  beforeAll(async () => {
    await api.init();
    admin = await api.createAccount("ADMIN");
  });

  afterAll(async () => {
    if (admin) {
      await api.database.deal.deleteMany({ where: { ownerId: admin.id } });
      await api.database.lead.deleteMany({ where: { ownerId: admin.id } });
      await api.database.contact.deleteMany({
        where: { companyId: { in: companyIds } },
      });
      await api.database.company.deleteMany({
        where: { id: { in: companyIds } },
      });
      await api.database.user.delete({ where: { id: admin.id } });
    }
    await api.app?.close();
  });

  it.each(["leads", "deals"])(
    "validates the resulting company and contact for %s",
    async (resource) => {
      const first = await api.database.company.create({
        data: { name: "First company" },
      });
      companyIds.push(first.id);
      const second = await api.database.company.create({
        data: { name: "Second company" },
      });
      companyIds.push(second.id);
      const firstContact = await api.database.contact.create({
        data: { name: "First contact", companyId: first.id },
      });
      const secondContact = await api.database.contact.create({
        data: { name: "Second contact", companyId: second.id },
      });
      const lead = await api.database.lead.create({
        data: { name: "Parent lead", ownerId: admin.id },
      });
      const create =
        resource === "leads"
          ? { name: "Linked lead" }
          : {
              title: "Linked deal",
              leadId: lead.id,
              value: 100,
              expectedCloseDate: "2027-02-01",
            };

      await api
        .as(admin, api.http.post(`/${resource}`))
        .send({ ...create, companyId: second.id, contactId: firstContact.id })
        .expect(400, {
          statusCode: 400,
          message: "Contact must belong to the selected company",
        });

      const { body } = await api
        .as(admin, api.http.post(`/${resource}`))
        .send({ ...create, companyId: first.id, contactId: firstContact.id })
        .expect(201);
      const path = `/${resource}/${body.id as string}`;
      await api
        .as(admin, api.http.patch(path))
        .send({ companyId: second.id })
        .expect(400);
      await api
        .as(admin, api.http.patch(path))
        .send({ contactId: secondContact.id })
        .expect(400);
      const saved = await api.as(admin, api.http.get(path)).expect(200);
      expect(saved.body).toMatchObject({
        companyId: first.id,
        contactId: firstContact.id,
      });

      await api
        .as(admin, api.http.patch(path))
        .send({ companyId: second.id, contactId: secondContact.id })
        .expect(200);
      const cleared = await api
        .as(admin, api.http.patch(path))
        .send({ companyId: first.id, contactId: null })
        .expect(200);
      expect(cleared.body).toMatchObject({
        companyId: first.id,
        contactId: null,
      });

      // Existing records can still be edited after a directory link is archived.
      await api
        .as(admin, api.http.delete(`/companies/${first.id}`))
        .expect(204);
      await api.as(admin, api.http.patch(path)).send(create).expect(200);
    },
  );
});
