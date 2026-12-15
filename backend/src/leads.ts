import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  BadRequestException,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
  PartialType,
} from "@nestjs/swagger";
import {
  Lead,
  LeadStatus,
  Prisma,
  Priority,
  Role,
  Source,
} from "@prisma/client";
import {
  IsEmail,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from "class-validator";
import { Account, CurrentUser } from "./auth";
import { Database } from "./database";
import { validateDirectoryLinks } from "./directory";
import {
  Page,
  PageQuery,
  pageResult,
  pageValues,
  Trim,
  WhenDefined,
} from "./validation";

export class CreateLead {
  @ApiProperty()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Trim()
  @IsEmail()
  @MaxLength(254)
  email?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(40)
  phone?: string | null;

  @ApiPropertyOptional({ enum: Source })
  @WhenDefined()
  @IsEnum(Source)
  source?: Source;

  @ApiPropertyOptional({ enum: LeadStatus })
  @WhenDefined()
  @IsEnum(LeadStatus)
  status?: LeadStatus;

  @ApiPropertyOptional({ enum: Priority })
  @WhenDefined()
  @IsEnum(Priority)
  priority?: Priority;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(5000)
  notes?: string | null;

  @ApiPropertyOptional({ format: "uuid" })
  @WhenDefined()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID()
  companyId?: string | null;

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID()
  contactId?: string | null;
}

class UpdateLead extends PartialType(CreateLead, {
  skipNullProperties: false,
}) {}

const sortFields = ["createdAt", "name", "status", "priority"] as const;
class LeadQuery extends PageQuery {
  @ApiPropertyOptional({ enum: LeadStatus })
  @IsOptional()
  @IsEnum(LeadStatus)
  status?: LeadStatus;

  @ApiPropertyOptional({ enum: Source })
  @IsOptional()
  @IsEnum(Source)
  source?: Source;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional({ enum: sortFields })
  @IsOptional()
  @IsIn(sortFields)
  sort: (typeof sortFields)[number] = "createdAt";

  @ApiPropertyOptional({ enum: ["asc", "desc"] })
  @IsOptional()
  @IsIn(["asc", "desc"])
  direction: Prisma.SortOrder = "desc";
}

export function ownedBy(user: Account): { ownerId?: string } {
  return user.role === Role.REP ? { ownerId: user.id } : {};
}

export function resolveOwner(user: Account, requested?: string): string {
  if (user.role === Role.REP && requested !== undefined)
    throw new ForbiddenException("Only administrators assign records");
  return requested ?? user.id;
}

export async function validateOwner(
  database: Pick<Database, "user">,
  id: string,
): Promise<void> {
  const owner = await database.user.findFirst({
    where: { id, active: true },
    select: { id: true },
  });
  if (!owner) throw new BadRequestException("Assigned user must be active");
}

const detail = {
  company: true,
  contact: true,
  tasks: { where: { archivedAt: null }, orderBy: { dueDate: "asc" }, take: 20 },
  activities: { orderBy: { createdAt: "desc" }, take: 20 },
  deals: {
    where: { archivedAt: null },
    orderBy: { createdAt: "desc" },
    take: 20,
  },
} satisfies Prisma.LeadInclude;

type LeadDetail = Prisma.LeadGetPayload<{ include: typeof detail }>;

@Injectable()
class LeadRepository {
  constructor(readonly database: Database) {}

  where(user: Account, id?: string): Prisma.LeadWhereInput {
    return { id, archivedAt: null, ...ownedBy(user) };
  }

  async list(user: Account, query: LeadQuery): Promise<Page<Lead>> {
    const where: Prisma.LeadWhereInput = {
      ...this.where(user),
      AND: [
        { status: query.status, source: query.source, ownerId: query.ownerId },
        query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: "insensitive" } },
                { email: { contains: query.search, mode: "insensitive" } },
              ],
            }
          : {},
      ],
    };
    const [items, total] = await this.database.$transaction(
      [
        this.database.lead.findMany({
          where,
          orderBy: [{ [query.sort]: query.direction }, { id: "asc" }],
          ...pageValues(query),
        }),
        this.database.lead.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return pageResult(items, total, query);
  }

  find(user: Account, id: string): Promise<LeadDetail | null> {
    return this.database.lead.findFirst({
      where: this.where(user, id),
      include: {
        ...detail,
        tasks: {
          ...detail.tasks,
          where: {
            archivedAt: null,
            assigneeId: user.role === Role.REP ? user.id : undefined,
          },
        },
        deals: {
          ...detail.deals,
          where: { ...detail.deals.where, ...ownedBy(user) },
        },
      },
    });
  }
}

@Injectable()
export class LeadsService {
  constructor(private readonly records: LeadRepository) {}

  list(user: Account, query: LeadQuery): Promise<Page<Lead>> {
    return this.records.list(user, query);
  }

  async get(user: Account, id: string): Promise<LeadDetail> {
    const lead = await this.records.find(user, id);
    if (!lead) throw new NotFoundException("Lead not found");
    return lead;
  }

  async create(user: Account, input: CreateLead): Promise<Lead> {
    const ownerId = resolveOwner(user, input.ownerId);
    await validateOwner(this.records.database, ownerId);
    await validateDirectoryLinks(this.records.database, user, input);
    return this.records.database.lead.create({
      data: {
        ...input,
        email: input.email?.toLowerCase() ?? input.email,
        ownerId,
      },
    });
  }

  async update(user: Account, id: string, input: UpdateLead): Promise<Lead> {
    await validateDirectoryLinks(this.records.database, user, input);
    if (input.ownerId !== undefined)
      await validateOwner(
        this.records.database,
        resolveOwner(user, input.ownerId),
      );
    return this.records.database.lead.update({
      where: { ...this.records.where(user, id), id },
      data: { ...input, email: input.email?.toLowerCase() ?? input.email },
    });
  }

  async archive(user: Account, id: string): Promise<void> {
    await this.records.database.lead.update({
      where: { ...this.records.where(user, id), id },
      data: { archivedAt: new Date() },
    });
  }
}

@ApiTags("leads")
@ApiBearerAuth()
@Controller("leads")
class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  @Post()
  create(
    @CurrentUser() user: Account,
    @Body() input: CreateLead,
  ): Promise<Lead> {
    return this.leads.create(user, input);
  }

  @Get()
  list(
    @CurrentUser() user: Account,
    @Query() query: LeadQuery,
  ): Promise<Page<Lead>> {
    return this.leads.list(user, query);
  }

  @Get(":id")
  get(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<LeadDetail> {
    return this.leads.get(user, id);
  }

  @Patch(":id")
  update(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: UpdateLead,
  ): Promise<Lead> {
    return this.leads.update(user, id, input);
  }

  @Delete(":id")
  @HttpCode(204)
  archive(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.leads.archive(user, id);
  }
}

@Module({
  controllers: [LeadsController],
  providers: [LeadRepository, LeadsService],
  exports: [LeadsService],
})
export class LeadsModule {}
