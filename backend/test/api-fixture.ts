import { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { Role } from "@prisma/client";
import { hash } from "bcrypt";
import { randomUUID } from "node:crypto";
import request, { Test } from "supertest";
import { AppModule } from "../src/app";
import { Database } from "../src/database";
import { configureHttp } from "../src/http";

interface TestAccount {
  id: string;
  token: string;
}

export class ApiFixture {
  app!: INestApplication;
  database!: Database;

  async init(): Promise<void> {
    this.app = await NestFactory.create(AppModule, { logger: false });
    configureHttp(this.app, "http://localhost:3000");
    await this.app.init();
    this.database = this.app.get(Database);
  }

  get http(): ReturnType<typeof request> {
    return request(this.app.getHttpServer());
  }

  async createAccount(role: Role): Promise<TestAccount> {
    const email = `${randomUUID()}@example.test`;
    const password = "integration fixture password";
    const account = await this.database.user.create({
      data: {
        email,
        name: "Test account",
        role,
        passwordHash: await hash(password, 4),
      },
    });
    const { body } = await this.http
      .post("/auth/login")
      .send({ email, password })
      .expect(200);
    return { id: account.id, token: body.accessToken as string };
  }

  as(account: TestAccount, test: Test): Test {
    return test.auth(account.token, { type: "bearer" });
  }
}
