import { GatewayTimeoutException } from "@nestjs/common";
import { GeminiProvider } from "../src/modules/ai/ai";
import { ApiFixture } from "./api-fixture";

describe("lead assistant API", () => {
  const api = new ApiFixture();
  let rep: Awaited<ReturnType<ApiFixture["createAccount"]>>;
  let other: typeof rep;
  let leadId: string;
  const provider = jest.spyOn(GeminiProvider.prototype, "generate");

  beforeAll(async () => {
    await api.init();
    [rep, other] = await Promise.all([
      api.createAccount("REP"),
      api.createAccount("REP"),
    ]);
    const lead = await api.database.lead.create({
      data: {
        name: "Taylor Morgan",
        email: "taylor@example.test",
        ownerId: rep.id,
        phone: "+92 300 1234567",
        notes:
          "Asked about onboarding. Call +92 300 1234567 or email taylor@example.test.",
      },
    });
    leadId = lead.id;
  });

  beforeEach(() => provider.mockReset());

  afterAll(async () => {
    provider.mockRestore();
    if (leadId) await api.database.lead.delete({ where: { id: leadId } });
    if (rep && other)
      await api.database.user.deleteMany({
        where: { id: { in: [rep.id, other.id] } },
      });
    await api.app?.close();
  });

  it("returns a summary and editable draft from minimized lead context", async () => {
    provider.mockResolvedValueOnce({
      summary: "Taylor asked about onboarding.",
    });
    provider.mockResolvedValueOnce({
      subject: "Onboarding follow-up",
      body: "Hello Taylor, would a quick call help?",
    });
    await api
      .as(rep, api.http.post(`/leads/${leadId}/ai/summary`))
      .expect(200, { summary: "Taylor asked about onboarding." });
    await api
      .as(rep, api.http.post(`/leads/${leadId}/ai/email-draft`))
      .expect(200, {
        subject: "Onboarding follow-up",
        body: "Hello Taylor, would a quick call help?",
      });
    expect(provider).toHaveBeenCalledWith(
      "summary",
      expect.objectContaining({
        firstName: "Taylor",
        notes: "Asked about onboarding. Call [redacted] or email [redacted].",
      }),
    );
    expect(JSON.stringify(provider.mock.calls)).not.toContain(
      "taylor@example.test",
    );
    expect(JSON.stringify(provider.mock.calls)).not.toContain("1234567");
    const unchanged = await api.database.lead.findUniqueOrThrow({
      where: { id: leadId },
    });
    expect(unchanged.notes).toContain("taylor@example.test");
  });

  it("blocks other owners before calling the provider", async () => {
    await api
      .as(other, api.http.post(`/leads/${leadId}/ai/email-draft`))
      .expect(404);
    expect(provider).not.toHaveBeenCalled();
  });

  it("handles timeout, provider failure and malformed responses", async () => {
    provider.mockRejectedValueOnce(
      new GatewayTimeoutException("internal timeout details"),
    );
    provider.mockRejectedValueOnce(new Error("internal provider details"));
    provider.mockResolvedValueOnce({ summary: " " });
    provider.mockResolvedValueOnce({ subject: "Good subject", body: [] });
    const path = `/leads/${leadId}/ai`;
    await api.as(rep, api.http.post(`${path}/summary`)).expect(504, {
      statusCode: 504,
      message: "The assistant timed out. Try again.",
    });
    await api.as(rep, api.http.post(`${path}/summary`)).expect(502, {
      statusCode: 502,
      message: "The assistant is temporarily unavailable. Try again.",
    });
    await api.as(rep, api.http.post(`${path}/summary`)).expect(502);
    await api.as(rep, api.http.post(`${path}/email-draft`)).expect(502);
  });
});
