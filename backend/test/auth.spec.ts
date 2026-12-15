import { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { AppModule } from "../src/app";
import { Database } from "../src/database";
import { configureHttp } from "../src/http";

const password = "synthetic login fixture";

describe("authentication and administration", () => {
  let app: INestApplication;
  let adminToken: string;
  let database: Database;
  let adminId: string;
  let representativeId: string;
  const representativeEmail = `${randomUUID()}@example.test`;

  beforeAll(async () => {
    const { hash } = await import("bcrypt");
    app = await NestFactory.create(AppModule, { logger: false });
    configureHttp(app, "http://localhost:3000");
    await app.init();
    database = app.get(Database);
    const admin = await database.user.create({
      data: {
        name: "Integration administrator",
        email: `${randomUUID()}@example.test`,
        role: "ADMIN",
        passwordHash: await hash(password, 4),
      },
    });
    adminId = admin.id;
    const login = await request(app.getHttpServer())
      .post("/auth/login")
      .send({ email: admin.email, password })
      .expect(200);
    expect(login.body.user).not.toHaveProperty("passwordHash");
    adminToken = login.body.accessToken as string;
    await request(app.getHttpServer())
      .post("/auth/login")
      .send({ email: admin.email, password: "incorrect" })
      .expect(401, {
        statusCode: 401,
        message: "Invalid credentials",
      });
  });

  afterAll(async () => {
    if (database)
      await database.user.deleteMany({
        where: { id: { in: [adminId, representativeId].filter(Boolean) } },
      });
    await app?.close();
  });

  it("requires authentication", async () => {
    await request(app.getHttpServer()).get("/auth/me").expect(401);
  });

  it("creates a representative, scopes admin routes and revokes inactive users", async () => {
    const http = request(app.getHttpServer());
    const created = await http
      .post("/users")
      .auth(adminToken, { type: "bearer" })
      .send({
        name: "Demo representative",
        email: representativeEmail,
        password,
      })
      .expect(201);
    representativeId = created.body.id as string;
    expect(created.body).not.toHaveProperty("passwordHash");
    const stored = await database.user.findUniqueOrThrow({
      where: { id: representativeId },
    });
    expect(stored.passwordHash).not.toBe(password);
    const login = await http
      .post("/auth/login")
      .send({ email: representativeEmail, password })
      .expect(200);
    const repToken = login.body.accessToken as string;
    await http.get("/users").auth(repToken, { type: "bearer" }).expect(403);
    await http.get("/auth/me").auth(repToken, { type: "bearer" }).expect(200);
    await http
      .patch(`/users/${representativeId}`)
      .auth(adminToken, { type: "bearer" })
      .send({ active: false })
      .expect(200);
    await http.get("/auth/me").auth(repToken, { type: "bearer" }).expect(401);
    await http
      .post("/auth/login")
      .send({ email: representativeEmail, password })
      .expect(401);
  });

  it("changes a password only with the current password and invalidates old sessions", async () => {
    const http = request(app.getHttpServer());
    const newPassword = "synthetic replacement password";
    await http
      .post("/auth/password")
      .auth(adminToken, { type: "bearer" })
      .send({ currentPassword: "incorrect", newPassword })
      .expect(400);
    await http
      .post("/auth/password")
      .auth(adminToken, { type: "bearer" })
      .send({ currentPassword: password, newPassword })
      .expect(204);
    await http.get("/auth/me").auth(adminToken, { type: "bearer" }).expect(401);
    const { email } = await database.user.findUniqueOrThrow({
      where: { id: adminId },
    });
    await http.post("/auth/login").send({ email, password }).expect(401);
    await http
      .post("/auth/login")
      .send({ email, password: newPassword })
      .expect(200);
  });
});
