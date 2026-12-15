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
import { NextFunction, Request, Response } from "express";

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
    } else if (
      error instanceof SyntaxError &&
      "type" in error &&
      error.type === "entity.parse.failed"
    ) {
      status = 400;
      message = "Request body must contain valid JSON";
    } else if (
      error instanceof Error &&
      "type" in error &&
      error.type === "entity.too.large"
    ) {
      status = 413;
      message = "Request body is too large";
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
  app.use((request: Request, response: Response, next: NextFunction): void => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    if (!request.path.startsWith("/api/docs"))
      response.setHeader("Cache-Control", "no-store");
    next();
  });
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
  const document = SwaggerModule.createDocument(app, config);
  const errorSchema = {
    type: "object",
    required: ["statusCode", "message"],
    properties: {
      statusCode: { type: "integer" },
      message: {
        oneOf: [
          { type: "string" },
          { type: "array", items: { type: "string" } },
        ],
      },
    },
  };
  for (const routes of Object.values(document.paths)) {
    for (const operation of [
      routes.get,
      routes.post,
      routes.patch,
      routes.delete,
    ]) {
      if (!operation) continue;
      const errors: Record<number, string> = {
        429: "Rate limit exceeded",
        500: "Unexpected server error",
      };
      if (operation.parameters?.length || operation.requestBody)
        errors[400] = "Invalid input";
      if (operation.security?.length) {
        errors[401] = "Authentication required or expired";
        errors[403] = "Forbidden action";
        if (
          operation.parameters?.some(
            (parameter) => "in" in parameter && parameter.in === "path",
          )
        )
          errors[404] = "Record unavailable";
      }
      for (const [code, description] of Object.entries(errors)) {
        operation.responses[code] ??= {
          description,
          content: { "application/json": { schema: errorSchema } },
        };
      }
    }
  }
  SwaggerModule.setup("api/docs", app, document);
}
