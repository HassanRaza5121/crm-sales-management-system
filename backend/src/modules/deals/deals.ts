import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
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
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
  PartialType,
} from "@nestjs/swagger";
import { Deal, DealStage, Prisma, Role } from "@prisma/client";
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { Account, CurrentUser } from "../auth/auth";
import { notify } from "../notifications/notifications";
import { Database } from "../../database";
import { validateDirectoryLinks } from "../directory/directory";
import { ownedBy, resolveOwner, validateOwner } from "../leads/ownership";
import {
  Page,
  PageQuery,
  pageResult,
  pageValues,
  Trim,
  WhenDefined,
} from "../../validation";

class DealInput {
  @ApiProperty()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title!: string;

  @ApiProperty({ minimum: 0 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999_999_999_999.99)
  value!: number;

  @ApiProperty({ format: "date-time" })
  @IsDateString({ strict: true })
  expectedCloseDate!: string;

  @ApiProperty({ format: "uuid" })
  @IsUUID()
  leadId!: string;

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

class DealUpdate extends PartialType(DealInput, {
  skipNullProperties: false,
}) {}

class StageInput {
  @ApiProperty({ enum: DealStage })
  @IsEnum(DealStage)
  stage!: DealStage;
}

const dealSort = ["createdAt", "value", "expectedCloseDate"] as const;

class DealQuery extends PageQuery {
  @ApiPropertyOptional({ enum: DealStage })
  @IsOptional()
  @IsEnum(DealStage)
  stage?: DealStage;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional({ enum: dealSort })
  @IsOptional()
  @IsIn(dealSort)
  sort: (typeof dealSort)[number] = "createdAt";

  @ApiPropertyOptional({ enum: ["asc", "desc"] })
  @IsOptional()
  @IsIn(["asc", "desc"])
  direction: Prisma.SortOrder = "desc";
}

const pipeline = [
  DealStage.NEW_OPPORTUNITY,
  DealStage.IN_DISCUSSION,
  DealStage.PROPOSAL,
  DealStage.NEGOTIATION,
  DealStage.WON,
];

export function canChangeStage(
  from: DealStage,
  to: DealStage,
  role: Role,
): boolean {
  if (from === to) return true;
  if (from === DealStage.WON || from === DealStage.LOST) {
    return role === Role.ADMIN && to === DealStage.NEW_OPPORTUNITY;
  }
  return (
    to === DealStage.LOST ||
    pipeline[pipeline.findIndex((stage) => stage === from) + 1] === to
  );
}

const details = {
  stageHistory: {
    include: { actor: { select: { id: true, name: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
  },
  company: { select: { id: true, name: true, archivedAt: true } },
  contact: { select: { id: true, name: true, archivedAt: true } },
  tasks: { where: { archivedAt: null }, orderBy: { dueDate: "asc" }, take: 20 },
  owner: { select: { id: true, name: true } },
  activities: {
    include: { author: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
    take: 20,
  },
} satisfies Prisma.DealInclude;

type DealDetail = Prisma.DealGetPayload<{ include: typeof details }>;

export function dealScope(user: Account): Prisma.DealWhereInput {
  return { archivedAt: null, ...ownedBy(user) };
}

@Injectable()
class DealRepository {
  constructor(readonly database: Database) {}

  async list(user: Account, query: DealQuery): Promise<Page<Deal>> {
    const where: Prisma.DealWhereInput = {
      ...dealScope(user),
      AND: { stage: query.stage, ownerId: query.ownerId },
      title: query.search
        ? { contains: query.search, mode: "insensitive" }
        : undefined,
    };
    const [items, total] = await this.database.$transaction(
      [
        this.database.deal.findMany({
          include: { owner: { select: { id: true, name: true } } },
          where,
          orderBy: [{ [query.sort]: query.direction }, { id: "asc" }],
          ...pageValues(query),
        }),
        this.database.deal.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return pageResult(items, total, query);
  }

  async lead(user: Account, id: string): Promise<{ ownerId: string }> {
    const lead = await this.database.lead.findFirst({
      where: { id, archivedAt: null, ...ownedBy(user) },
      select: { ownerId: true },
    });
    if (!lead) throw new BadRequestException("Lead is unavailable");
    return lead;
  }

  get(user: Account, id: string): Promise<DealDetail | null> {
    return this.database.deal.findFirst({
      where: { ...dealScope(user), id },
      include: {
        ...details,
        tasks: {
          ...details.tasks,
          where: {
            archivedAt: null,
            assigneeId: user.role === Role.REP ? user.id : undefined,
          },
        },
      },
    });
  }
}

@Injectable()
class DealsService {
  constructor(private readonly records: DealRepository) {}

  list(user: Account, query: DealQuery): Promise<Page<Deal>> {
    return this.records.list(user, query);
  }

  async get(user: Account, id: string): Promise<DealDetail> {
    const deal = await this.records.get(user, id);
    if (!deal) throw new NotFoundException("Deal not found");
    return deal;
  }

  async create(user: Account, input: DealInput): Promise<Deal> {
    const lead = await this.records.lead(user, input.leadId);
    const ownerId =
      user.role === Role.ADMIN && input.ownerId === undefined
        ? lead.ownerId
        : resolveOwner(user, input.ownerId);
    await validateOwner(this.records.database, ownerId);
    return this.records.database.$transaction(async (tx) => {
      await validateDirectoryLinks(tx, user, input);
      return tx.deal.create({
        data: {
          ...input,
          ownerId,
          expectedCloseDate: new Date(input.expectedCloseDate),
        },
      });
    });
  }

  async update(user: Account, id: string, input: DealUpdate): Promise<Deal> {
    if (input.leadId) await this.records.lead(user, input.leadId);
    if (input.ownerId !== undefined)
      await validateOwner(
        this.records.database,
        resolveOwner(user, input.ownerId),
      );
    const where = { ...dealScope(user), id };
    const data = {
      ...input,
      expectedCloseDate: input.expectedCloseDate
        ? new Date(input.expectedCloseDate)
        : undefined,
    };
    const db = this.records.database;
    if (input.companyId === undefined && input.contactId === undefined)
      return db.deal.update({ where, data });

    return db.$transaction(async (tx) => {
      const previous = await tx.deal.findFirst({
        where,
        select: { companyId: true, contactId: true },
      });
      if (!previous) throw new NotFoundException("Deal not found");
      await validateDirectoryLinks(tx, user, input, previous);
      try {
        return await tx.deal.update({ where: { ...where, ...previous }, data });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2025"
        )
          throw new ConflictException(
            "Deal changed. Reload the deal and try again",
          );
        throw error;
      }
    });
  }

  async archive(user: Account, id: string): Promise<void> {
    await this.records.database.deal.update({
      where: { ...dealScope(user), id },
      data: { archivedAt: new Date() },
    });
  }

  async changeStage(
    user: Account,
    id: string,
    stage: DealStage,
  ): Promise<Deal> {
    return this.records.database.$transaction(async (tx) => {
      const where = { ...dealScope(user), id };
      const deal = await tx.deal.findFirst({ where });
      if (!deal) throw new NotFoundException("Deal not found");
      if (deal.stage === stage) return deal;
      if (!canChangeStage(deal.stage, stage, user.role)) {
        throw new BadRequestException("That stage change is not allowed");
      }
      const result = await tx.deal.updateMany({
        where: { ...where, stage: deal.stage, updatedAt: deal.updatedAt },
        data: { stage, wonAt: stage === DealStage.WON ? new Date() : null },
      });
      if (result.count !== 1)
        throw new ConflictException(
          "Deal changed. Reload the deal and try again",
        );
      const history = await tx.dealStageHistory.create({
        data: {
          dealId: id,
          actorId: user.id,
          fromStage: deal.stage,
          toStage: stage,
        },
      });
      if (stage === DealStage.PROPOSAL) {
        await tx.task.createMany({
          data: {
            title: "Follow up on the proposal",
            dueDate: new Date(Date.now() + 3 * 86_400_000),
            assigneeId: deal.ownerId,
            dealId: id,
            automationKey: `deal-proposal:${id}`,
          },
          skipDuplicates: true,
        });
      }
      if (stage === DealStage.WON) {
        await notify(tx, {
          recipientId: deal.ownerId,
          kind: "DEAL_WON",
          recordId: id,
          eventKey: `deal-won:${history.id}`,
        });
      }
      return tx.deal.findUniqueOrThrow({ where: { id } });
    });
  }
}

@ApiTags("deals")
@ApiBearerAuth()
@Controller("deals")
class DealsController {
  constructor(private readonly deals: DealsService) {}

  @Post()
  create(
    @CurrentUser() user: Account,
    @Body() input: DealInput,
  ): Promise<Deal> {
    return this.deals.create(user, input);
  }

  @Get()
  list(
    @CurrentUser() user: Account,
    @Query() query: DealQuery,
  ): Promise<Page<Deal>> {
    return this.deals.list(user, query);
  }

  @Get(":id")
  get(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<DealDetail> {
    return this.deals.get(user, id);
  }

  @Patch(":id")
  update(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: DealUpdate,
  ): Promise<Deal> {
    return this.deals.update(user, id, input);
  }

  @Patch(":id/stage")
  stage(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: StageInput,
  ): Promise<Deal> {
    return this.deals.changeStage(user, id, input.stage);
  }

  @Delete(":id")
  @HttpCode(204)
  archive(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.deals.archive(user, id);
  }
}

@Module({
  providers: [DealRepository, DealsService],
  controllers: [DealsController],
})
export class DealsModule {}
