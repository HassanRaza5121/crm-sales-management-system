import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  INestApplication,
  ValidationPipe,
} from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { Prisma } from "@prisma/client";
import { Response } from "express";

@Catch()
class HttpErrors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    let status = 500;
    let message: string | string[] = "An unexpected error occurred";
    if (error instanceof HttpException && error.getStatus() < 500) {
      status = error.getStatus();
      const body = error.getResponse();
      message =
        typeof body === "string"
          ? body
          : ((body as { message?: string | string[] }).message ??
            error.message);
    } else if (
      error instanceof HttpException &&
      [502, 503, 504].includes(error.getStatus())
    ) {
      status = error.getStatus();
      message =
        status === 504
          ? "The assistant timed out. Try again."
          : "The assistant is temporarily unavailable. Try again.";
    } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        status = 409;
        message = "A record with those details already exists";
      } else if (error.code === "P2025") {
        status = 404;
        message = "Record not found";
      } else if (["P2003", "P2004"].includes(error.code)) {
        status = 400;
        message = "Invalid record relationship";
      }
    }
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .json({ statusCode: status, message });
  }
}

export function configureHttp(
  app: INestApplication,
  frontendOrigin: string,
): void {
  app.enableCors({ origin: frontendOrigin });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpErrors());
  const config = new DocumentBuilder()
    .setTitle("Sales CRM")
    .setVersion("1.0")
    .addBearerAuth()
    .build();
  SwaggerModule.setup(
    "api/docs",
    app,
    SwaggerModule.createDocument(app, config),
  );
}
