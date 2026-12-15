import { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import request from "supertest";
import { HealthController } from "../src/app";
import { configureHttp } from "../src/http";

describe("HTTP bootstrap", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await NestFactory.create(
      { module: class HealthTestModule {}, controllers: [HealthController] },
      { logger: false },
    );
    configureHttp(app, "http://localhost:3000");
    await app.init();
  });

  afterAll(async () => app.close());

  it("exposes the health endpoint and Swagger spec", async () => {
    await request(app.getHttpServer())
      .get("/health")
      .expect(200, { status: "ok" });
    await request(app.getHttpServer()).get("/api/docs-json").expect(200);
  });

  it("returns a consistent error body", async () => {
    await request(app.getHttpServer()).get("/missing").expect(404, {
      statusCode: 404,
      message: "Cannot GET /missing",
    });
  });
});
