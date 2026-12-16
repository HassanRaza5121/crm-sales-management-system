import {
  BadGatewayException,
  GatewayTimeoutException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { GeminiProvider } from "../src/modules/ai/ai";

const context = {
  firstName: "Demo",
  status: "NEW",
  source: "OTHER",
  priority: "MEDIUM",
};

describe("Gemini transport", () => {
  const previousKey = process.env.GEMINI_API_KEY;
  const provider = new GeminiProvider();
  const transport = jest.spyOn(globalThis, "fetch");

  beforeEach(() => {
    process.env.GEMINI_API_KEY = "synthetic-provider-test-key";
    transport.mockReset();
  });

  afterAll(() => {
    transport.mockRestore();
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  });

  it("reads only structured candidate output", async () => {
    transport.mockResolvedValue(
      Response.json({
        candidates: [
          {
            finishReason: "STOP",
            content: {
              parts: [
                { text: "internal thought", thought: true },
                { text: '{"summary":"Demo result"}' },
              ],
            },
          },
        ],
      }),
    );
    await expect(provider.generate("summary", context)).resolves.toEqual({
      summary: "Demo result",
    });
    expect(transport).toHaveBeenCalledWith(
      expect.stringMatching(/^https:\/\/generativelanguage\.googleapis\.com\//),
      expect.objectContaining({
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": "synthetic-provider-test-key",
        },
      }),
    );
  });

  it("normalizes rate limits, decoding failures and timeouts", async () => {
    transport.mockResolvedValueOnce(new Response("", { status: 429 }));
    transport.mockResolvedValueOnce(
      Response.json({
        candidates: [
          {
            finishReason: "STOP",
            content: { parts: [{ text: "invalid JSON" }] },
          },
        ],
      }),
    );
    transport.mockRejectedValueOnce(
      Object.assign(new Error("simulated timeout"), { name: "TimeoutError" }),
    );
    await expect(provider.generate("summary", context)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(provider.generate("summary", context)).rejects.toBeInstanceOf(
      BadGatewayException,
    );
    await expect(provider.generate("summary", context)).rejects.toBeInstanceOf(
      GatewayTimeoutException,
    );
  });
});
