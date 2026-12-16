import { ForbiddenException } from "@nestjs/common";
import { Lead } from "@prisma/client";
import { Account } from "../src/modules/auth/auth";
import { resolveOwner } from "../src/modules/leads/ownership";
import { ApiFixture } from "./api-fixture";

describe("lead assignment rules", () => {
  const user: Account = {
    id: "self",
    name: "User",
    email: "user@example.test",
    active: true,
    role: "REP",
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
  it("assigns a representative's new lead to themselves", () => {
    expect(resolveOwner(user)).toBe(user.id);
    expect(() => resolveOwner(user, user.id)).toThrow(ForbiddenException);
  });

  it("allows an administrator to assign another owner", () => {
    expect(resolveOwner({ ...user, role: "ADMIN" }, "selected")).toBe(
      "selected",
    );
  });
});

describe("lead HTTP API", () => {
  const api = new ApiFixture();
  let rep: Awaited<ReturnType<ApiFixture["createAccount"]>>;
  let other: typeof rep;
  let admin: typeof rep;

  beforeAll(async () => {
    await api.init();
    [rep, other, admin] = await Promise.all(
      ["REP", "REP", "ADMIN"].map((role) =>
        api.createAccount(role as "REP" | "ADMIN"),
      ),
    );
  });

  afterAll(async () => {
    if (rep && other && admin) {
      const ids = [rep.id, other.id, admin.id];
      await api.database.lead.deleteMany({ where: { ownerId: { in: ids } } });
      await api.database.user.deleteMany({ where: { id: { in: ids } } });
    }
    await api.app?.close();
  });

  it("filters, paginates and scopes reads and writes", async () => {
    const http = api.http;
    const created = await api
      .as(rep, http.post("/leads"))
      .send({
        name: "Aster demo",
        email: "ASTER@example.test",
        source: "REFERRAL",
      })
      .expect(201);
    const lead = created.body as Lead;
    expect(lead).toMatchObject({
      email: "aster@example.test",
      ownerId: rep.id,
      status: "NEW",
    });

    await api
      .as(admin, http.post("/leads"))
      .send({ name: "Aster second", source: "REFERRAL", ownerId: other.id })
      .expect(201);
    const listing = await api
      .as(admin, http.get("/leads"))
      .query({
        search: "aster",
        source: "REFERRAL",
        limit: 1,
        page: 2,
        sort: "name",
        direction: "asc",
      })
      .expect(200);
    expect(listing.body).toMatchObject({
      total: 2,
      page: 2,
      limit: 1,
      items: [{ name: "Aster second" }],
    });
    const personal = await api
      .as(rep, http.get("/leads"))
      .query({ ownerId: other.id })
      .expect(200);
    expect(personal.body).toMatchObject({ total: 0, items: [] });
    await api.as(other, http.get(`/leads/${lead.id}`)).expect(404);
    await api
      .as(other, http.patch(`/leads/${lead.id}`))
      .send({ name: "Blocked" })
      .expect(404);
    await api
      .as(rep, http.patch(`/leads/${lead.id}`))
      .send({ ownerId: other.id })
      .expect(403);
    await api.as(rep, http.get("/leads/invalid")).expect(400);
    await api
      .as(rep, http.post("/leads"))
      .send({ name: "Bad", unexpected: true })
      .expect(400);
    await api
      .as(rep, http.patch(`/leads/${lead.id}`))
      .send({ status: "CONTACTED" })
      .expect(200);
    await api.as(rep, http.delete(`/leads/${lead.id}`)).expect(204);
    await api.as(rep, http.get(`/leads/${lead.id}`)).expect(404);
  });
});
