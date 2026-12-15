import { ApiFixture } from "./api-fixture";

describe("HTTP boundary", () => {
  const api = new ApiFixture();

  beforeAll(async () => api.init());
  afterAll(async () => api.app?.close());

  it("denies protected routes and prevents caching", async () => {
    for (const path of [
      "/auth/me",
      "/users",
      "/leads",
      "/companies",
      "/contacts",
      "/deals",
      "/tasks",
      "/dashboard",
    ]) {
      await api.http.get(path).expect("Cache-Control", "no-store").expect(401);
    }
  });

  it("rejects malformed and oversized JSON", async () => {
    await api.http
      .post("/auth/login")
      .type("json")
      .send('{"email":')
      .expect(400);
    await api.http
      .post("/auth/login")
      .type("json")
      .send({ password: "x".repeat(110_000) })
      .expect(413);
  });

  it("advertises only the selected browser origin", async () => {
    await api.http
      .options("/leads")
      .set({
        Origin: "http://localhost:3000",
        "Access-Control-Request-Method": "POST",
      })
      .expect("Access-Control-Allow-Origin", "http://localhost:3000")
      .expect(204);
    const response = await api.http
      .options("/leads")
      .set({
        Origin: "https://unrelated.example.test",
        "Access-Control-Request-Method": "POST",
      })
      .expect(204);
    expect(response.headers["access-control-allow-origin"]).not.toBe(
      "https://unrelated.example.test",
    );
  });

  it("rate limits repeated login requests", async () => {
    for (let attempt = 0; attempt < 8; attempt++) {
      await api.http
        .post("/auth/login")
        .send({ email: "invalid", password: "synthetic" })
        .expect(400);
    }
    await api.http
      .post("/auth/login")
      .send({ email: "invalid", password: "synthetic" })
      .expect(429);
  });

  it("documents authentication and consistent HTTP errors", async () => {
    const response = await api.http.get("/api/docs-json").expect(200);
    expect(
      response.body.paths["/leads/{id}"].get.responses[404].content[
        "application/json"
      ].schema,
    ).toMatchObject({ required: ["statusCode", "message"] });
  });
});
