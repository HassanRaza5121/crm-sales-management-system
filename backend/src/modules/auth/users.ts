import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from "@nestjs/swagger";
import { Prisma, Role } from "@prisma/client";
import { hash } from "bcrypt";
import {
  IsBoolean,
  IsEmail,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";
import { Account, publicUser, Roles } from "./auth";
import { Database } from "../../database";
import {
  Page,
  PageQuery,
  pageResult,
  pageValues,
  Trim,
  WhenDefined,
} from "../../validation";

class CreateUser {
  @ApiProperty()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty()
  @Trim()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ format: "password", minLength: 12 })
  @IsString()
  @MinLength(12)
  @MaxLength(72)
  password!: string;
}

class UpdateUser {
  @ApiPropertyOptional()
  @WhenDefined()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @WhenDefined()
  @Trim()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional()
  @WhenDefined()
  @IsBoolean()
  active?: boolean;
}

@Injectable()
class UsersService {
  constructor(private readonly database: Database) {}

  async create(input: CreateUser): Promise<Account> {
    if (Buffer.byteLength(input.password) > 72)
      throw new BadRequestException("Password exceeds 72 bytes");
    return this.database.user.create({
      data: {
        name: input.name,
        email: input.email.toLowerCase(),
        passwordHash: await hash(input.password, 12),
      },
      select: publicUser,
    });
  }

  async list(query: PageQuery): Promise<Page<Account>> {
    const where: Prisma.UserWhereInput = query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: "insensitive" } },
            { email: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {};
    const [items, total] = await this.database.$transaction(
      [
        this.database.user.findMany({
          where,
          select: publicUser,
          orderBy: [{ name: "asc" }, { id: "asc" }],
          ...pageValues(query),
        }),
        this.database.user.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return pageResult(items, total, query);
  }

  async get(id: string): Promise<Account> {
    const user = await this.database.user.findUnique({
      where: { id },
      select: publicUser,
    });
    if (!user) throw new NotFoundException("User not found");
    return user;
  }

  async update(id: string, input: UpdateUser): Promise<Account> {
    const user = await this.get(id);
    if (user.role === Role.ADMIN && input.active === false)
      throw new BadRequestException("Administrator cannot be deactivated");
    return this.database.user.update({
      where: { id },
      data: {
        name: input.name,
        email: input.email?.toLowerCase(),
        active: input.active,
      },
      select: publicUser,
    });
  }
}

@ApiTags("users")
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller("users")
class UsersController {
  constructor(private readonly users: UsersService) {}

  @Post()
  create(@Body() input: CreateUser): Promise<Account> {
    return this.users.create(input);
  }

  @Get()
  list(@Query() query: PageQuery): Promise<Page<Account>> {
    return this.users.list(query);
  }

  @Get(":id")
  get(@Param("id", new ParseUUIDPipe()) id: string): Promise<Account> {
    return this.users.get(id);
  }

  @Patch(":id")
  update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: UpdateUser,
  ): Promise<Account> {
    return this.users.update(id, input);
  }
}

@Module({ controllers: [UsersController], providers: [UsersService] })
export class UsersModule {}
