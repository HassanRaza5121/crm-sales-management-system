import {
  Body,
  BadRequestException,
  ConflictException,
  CanActivate,
  Controller,
  createParamDecorator,
  ExecutionContext,
  Get,
  HttpCode,
  Injectable,
  Module,
  Post,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { JwtModule, JwtService } from "@nestjs/jwt";
import { ApiBearerAuth, ApiProperty, ApiTags } from "@nestjs/swagger";
import { Throttle, ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { Prisma, Role } from "@prisma/client";
import { compare, hash } from "bcrypt";
import { IsEmail, IsString, MaxLength, MinLength } from "class-validator";
import { Request } from "express";
import { readConfig } from "../../config";
import { Database } from "../../database";

export const publicUser = {
  id: true,
  name: true,
  email: true,
  role: true,
  active: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type Account = Prisma.UserGetPayload<{ select: typeof publicUser }>;
type AuthRequest = Request & { user?: Account };

export const Public = (): ReturnType<typeof SetMetadata> =>
  SetMetadata("public", true);
export const Roles = (...roles: Role[]): ReturnType<typeof SetMetadata> =>
  SetMetadata("roles", roles);
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Account => {
    const user = context.switchToHttp().getRequest<AuthRequest>().user;
    if (!user) throw new UnauthorizedException();
    return user;
  },
);

class Credentials {
  @ApiProperty()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ format: "password" })
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password!: string;
}

class PasswordChange {
  @ApiProperty({ format: "password" })
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  currentPassword!: string;

  @ApiProperty({ format: "password", minLength: 12 })
  @IsString()
  @MinLength(12)
  @MaxLength(72)
  newPassword!: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly database: Database,
    private readonly jwt: JwtService,
  ) {}

  async login(
    input: Credentials,
  ): Promise<{ accessToken: string; user: Account }> {
    const record = await this.database.user.findUnique({
      where: { email: input.email.trim().toLowerCase() },
      select: { ...publicUser, passwordHash: true, sessionVersion: true },
    });
    const valid = await compare(
      input.password,
      record?.passwordHash ??
        "$2b$12$sLCz9CoFDgJHGSQ7V6A.W.OneBGXkY0hNFevXRBJnfHa0JDbY7y7G",
    );
    if (!valid || !record?.active || Buffer.byteLength(input.password) > 72) {
      throw new UnauthorizedException("Invalid credentials");
    }
    const { id, name, email, role, active, createdAt, updatedAt } = record;
    return {
      accessToken: await this.jwt.signAsync({
        sub: id,
        ver: record.sessionVersion,
      }),
      user: { id, name, email, role, active, createdAt, updatedAt },
    };
  }

  async changePassword(user: Account, input: PasswordChange): Promise<void> {
    if (
      Buffer.byteLength(input.currentPassword) > 72 ||
      Buffer.byteLength(input.newPassword) > 72
    ) {
      throw new BadRequestException("Passwords must be at most 72 bytes");
    }
    if (input.currentPassword === input.newPassword)
      throw new BadRequestException("Choose a different password");
    const record = await this.database.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true, sessionVersion: true },
    });
    if (
      !record ||
      !(await compare(input.currentPassword, record.passwordHash))
    ) {
      throw new BadRequestException("Current password is incorrect");
    }
    const result = await this.database.user.updateMany({
      where: {
        id: user.id,
        active: true,
        sessionVersion: record.sessionVersion,
      },
      data: {
        passwordHash: await hash(input.newPassword, 12),
        sessionVersion: { increment: 1 },
      },
    });
    if (result.count !== 1)
      throw new ConflictException("Account changed. Sign in again and retry.");
  }
}

@Injectable()
class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly database: Database,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (
      this.reflector.getAllAndOverride<boolean>("public", [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const token = /^Bearer ([^\s]+)$/.exec(
      request.headers.authorization ?? "",
    )?.[1];
    if (!token) throw new UnauthorizedException();
    let claims: { sub?: unknown; ver?: unknown };
    try {
      claims = await this.jwt.verifyAsync<{ sub?: unknown; ver?: unknown }>(
        token,
        {
          algorithms: ["HS256"],
        },
      );
    } catch {
      throw new UnauthorizedException();
    }
    if (typeof claims.sub !== "string" || !/^[\da-f-]{36}$/i.test(claims.sub))
      throw new UnauthorizedException();
    const user = await this.database.user.findUnique({
      where: { id: claims.sub },
      select: { ...publicUser, sessionVersion: true },
    });
    if (!user?.active) throw new UnauthorizedException();
    const { sessionVersion, ...account } = user;
    if (sessionVersion !== (claims.ver ?? 0)) throw new UnauthorizedException();
    request.user = account;
    return true;
  }
}

@Injectable()
class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[]>("roles", [
      context.getHandler(),
      context.getClass(),
    ]);
    const user = context.switchToHttp().getRequest<AuthRequest>().user;
    return !roles || (user !== undefined && roles.includes(user.role));
  }
}

@ApiTags("auth")
@Controller("auth")
class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post("login")
  @HttpCode(200)
  login(@Body() input: Credentials): ReturnType<AuthService["login"]> {
    return this.auth.login(input);
  }

  @ApiBearerAuth()
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post("password")
  @HttpCode(204)
  password(
    @CurrentUser() user: Account,
    @Body() input: PasswordChange,
  ): Promise<void> {
    return this.auth.changePassword(user, input);
  }

  @ApiBearerAuth()
  @Get("me")
  me(@CurrentUser() user: Account): Account {
    return user;
  }
}

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => {
        const { jwtSecret, jwtExpiresIn } = readConfig();
        return { secret: jwtSecret, signOptions: { expiresIn: jwtExpiresIn } };
      },
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule {}
