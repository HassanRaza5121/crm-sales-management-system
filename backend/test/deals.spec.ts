import { DealStage } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { canChangeStage } from "../src/modules/deals/deals";
import { ApiFixture } from "./api-fixture";

describe("deal stage rules", () => {
  it("advances one stage at a time and allows loss from an open stage", () => {
    expect(canChangeStage("NEW_OPPORTUNITY", "IN_DISCUSSION", "REP")).toBe(
      true,
    );
    expect(canChangeStage("NEW_OPPORTUNITY", "WON", "ADMIN")).toBe(false);
    expect(canChangeStage("PROPOSAL", "LOST", "REP")).toBe(true);
  });

  it("allows only an administrator to reopen at the start of the pipeline", () => {
    expect(canChangeStage("WON", "NEW_OPPORTUNITY", "REP")).toBe(false);
    expect(canChangeStage("LOST", "PROPOSAL", "ADMIN")).toBe(false);
    expect(canChangeStage("LOST", "NEW_OPPORTUNITY", "ADMIN")).toBe(true);
  });
});

describe("deal HTTP API", () => {
  const api = new ApiFixture();
  let admin: Awaited<ReturnType<ApiFixture["createAccount"]>>;
  let owner: typeof admin;
  let other: typeof admin;
  let dealId: string;
  let leadId: string;

  beforeAll(async () => {
    await api.init();
    [admin, owner, other] = await Promise.all([
      api.createAccount("ADMIN"),
      api.createAccount("REP"),
      api.createAccount("REP"),
    ]);
    const lead = await api.database.lead.create({
      data: { name: "Pipeline fixture", ownerId: owner.id },
    });
    leadId = lead.id;
  });

  afterAll(async () => {
    if (dealId) {
      await api.database.task.deleteMany({ where: { dealId } });
      await api.database.dealStageHistory.deleteMany({ where: { dealId } });
      await api.database.deal.delete({ where: { id: dealId } });
    }
    if (leadId) await api.database.lead.delete({ where: { id: leadId } });
    if (admin && owner && other)
      await api.database.user.deleteMany({
        where: { id: { in: [admin.id, owner.id, other.id] } },
      });
    await api.app?.close();
  });

  it("validates creation and records each allowed stage transition once", async () => {
    const http = api.http;
    const input = {
      title: "Workshop onboarding",
      value: 1350.25,
      expectedCloseDate: "2027-02-01",
      leadId,
    };
    await api
      .as(owner, http.post("/deals"))
      .send({ ...input, value: -1 })
      .expect(400);
    await api
      .as(owner, http.post("/deals"))
      .send({ ...input, leadId: randomUUID() })
      .expect(400);
    await api.as(other, http.post("/deals")).send(input).expect(400);
    const created = await api
      .as(owner, http.post("/deals"))
      .send(input)
      .expect(201);
    dealId = created.body.id as string;
    expect(created.body).toMatchObject({
      ownerId: owner.id,
      value: "1350.25",
      stage: "NEW_OPPORTUNITY",
    });
    await api.as(other, http.get(`/deals/${dealId}`)).expect(404);
    await api
      .as(other, http.patch(`/deals/${dealId}/stage`))
      .send({ stage: DealStage.IN_DISCUSSION })
      .expect(404);
    await api
      .as(owner, http.patch(`/deals/${dealId}/stage`))
      .send({ stage: DealStage.WON })
      .expect(400);
    for (const stage of [
      DealStage.IN_DISCUSSION,
      DealStage.PROPOSAL,
      DealStage.NEGOTIATION,
      DealStage.WON,
      DealStage.WON,
    ]) {
      await api
        .as(owner, http.patch(`/deals/${dealId}/stage`))
        .send({ stage })
        .expect(200);
    }
    const detail = await api
      .as(owner, http.get(`/deals/${dealId}`))
      .expect(200);
    expect(detail.body.stageHistory).toHaveLength(4);
    expect(detail.body.stageHistory[0]).toMatchObject({
      fromStage: "NEGOTIATION",
      toStage: "WON",
      actorId: owner.id,
    });
    expect(detail.body.wonAt).toBeTruthy();
    expect(detail.body.tasks).toEqual([
      expect.objectContaining({
        title: "Follow up on the proposal",
        assigneeId: owner.id,
      }),
    ]);
    const inbox = await api.as(owner, http.get("/notifications")).expect(200);
    expect(inbox.body.items).toEqual([
      expect.objectContaining({ kind: "DEAL_WON", recordId: dealId }),
    ]);
    const noticeId = inbox.body.items[0].id as string;
    await api
      .as(other, http.patch(`/notifications/${noticeId}/read`))
      .expect(204);
    const unread = await api.as(owner, http.get("/notifications")).expect(200);
    expect(unread.body.unread).toBe(1);
    await api
      .as(owner, http.patch(`/notifications/${noticeId}/read`))
      .expect(204);
    const read = await api.as(owner, http.get("/notifications")).expect(200);
    expect(read.body.unread).toBe(0);
    await api
      .as(owner, http.patch(`/deals/${dealId}/stage`))
      .send({ stage: DealStage.NEW_OPPORTUNITY })
      .expect(400);
    const reopened = await api
      .as(admin, http.patch(`/deals/${dealId}/stage`))
      .send({ stage: DealStage.NEW_OPPORTUNITY })
      .expect(200);
    expect(reopened.body.wonAt).toBeNull();
    await api
      .as(owner, http.get(`/leads/${leadId}`))
      .expect(200)
      .expect(({ body }) =>
        expect(body.deals).toEqual([expect.objectContaining({ id: dealId })]),
      );
  });
});
