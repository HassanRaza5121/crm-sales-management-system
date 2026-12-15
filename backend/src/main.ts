import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app";
import { readConfig } from "./config";
import { configureHttp } from "./http";

async function main(): Promise<void> {
  const config = readConfig();
  const app = await NestFactory.create(AppModule);
  configureHttp(app, config.frontendOrigin);
  app.enableShutdownHooks();
  await app.listen(config.port, "0.0.0.0");
}

void main();
