import {
  BadRequestException,
  Body,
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
import { Activity, Prisma, Role, Task, TaskStatus } from "@prisma/client";
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from "class-validator";
import { Account, CurrentUser } from "../auth/auth";
import { Database } from "../../database";
import { dealScope } from "../deals/deals";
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

class TaskInput {
  @ApiProperty()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(5000)
  description?: string | null;

  @ApiProperty({ format: "date-time" })
  @IsDateString({ strict: true })
  dueDate!: string;

  @ApiPropertyOptional({ format: "uuid" })
  @WhenDefined()
  @IsUUID()
  assigneeId?: string;

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID()
  leadId?: string | null;

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID()
  contactId?: string | null;

  @ApiPropertyOptional({ format: "uuid", nullable: true })
  @IsOptional()
  @IsUUID()
  dealId?: string | null;
}

class TaskUpdate extends PartialType(TaskInput, {
  skipNullProperties: false,
}) {}

class StatusInput {
  @ApiProperty({ enum: TaskStatus })
  @IsEnum(TaskStatus)
  status!: TaskStatus;
}

class TaskQuery extends PageQuery {
  @ApiPropertyOptional({ enum: ["upcoming", "overdue"] })
  @IsOptional()
  @IsIn(["upcoming", "overdue"])
  view?: "upcoming" | "overdue";

  @ApiPropertyOptional({ enum: TaskStatus })
  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  assigneeId?: string;

  @ApiPropertyOptional({ enum: ["asc", "desc"] })
  @IsOptional()
  @IsIn(["asc", "desc"])
  direction: Prisma.SortOrder = "asc";
}

class NoteInput {
  @ApiProperty()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  note!: string;
}

type Links = {
  leadId?: string | null;
  dealId?: string | null;
  contactId?: string | null;
};
type ActivityTarget = { leadId: string } | { dealId: string };

function taskScope(user: Account): { archivedAt: null; assigneeId?: string } {
  return {
    archivedAt: null,
    assigneeId: user.role === Role.REP ? user.id : undefined,
  };
}

export function dueWindow(
  view: TaskQuery["view"],
  now: Date,
): Prisma.TaskWhereInput {
  if (!view) return {};
  return {
    status: TaskStatus.PENDING,
    dueDate: view === "overdue" ? { lt: now } : { gte: now },
  };
}

async function validateTargets(
  database: Database,
  user: Account,
  links: Links,
): Promise<void> {
  if (
    links.leadId &&
    !(await database.lead.findFirst({
      where: { id: links.leadId, archivedAt: null, ...ownedBy(user) },
      select: { id: true },
    }))
  )
    throw new BadRequestException("Lead is unavailable");
  if (
    links.dealId &&
    !(await database.deal.findFirst({
      where: { ...dealScope(user), id: links.dealId },
      select: { id: true },
    }))
  )
    throw new BadRequestException("Deal is unavailable");
  await validateDirectoryLinks(database, user, links);
}

@Injectable()
class TaskService {
  constructor(private readonly database: Database) {}

  async list(user: Account, query: TaskQuery): Promise<Page<Task>> {
    const where: Prisma.TaskWhereInput = {
      ...taskScope(user),
      AND: [
        { status: query.status, assigneeId: query.assigneeId },
        dueWindow(query.view, new Date()),
      ],
      title: query.search
        ? { contains: query.search, mode: "insensitive" }
        : undefined,
    };
    const [items, total] = await this.database.$transaction(
      [
        this.database.task.findMany({
          include: { assignee: { select: { id: true, name: true } } },
          where,
          ...pageValues(query),
          orderBy: [{ dueDate: query.direction }, { id: "asc" }],
        }),
        this.database.task.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return pageResult(items, total, query);
  }

  async get(user: Account, id: string): Promise<Task> {
    const task = await this.database.task.findFirst({
      where: { ...taskScope(user), id },
      include: { assignee: { select: { id: true, name: true } } },
    });
    if (!task) throw new NotFoundException("Task not found");
    return task;
  }

  async create(user: Account, input: TaskInput): Promise<Task> {
    if (!input.leadId && !input.contactId && !input.dealId)
      throw new BadRequestException("Link the task to a lead, contact or deal");
    const assigneeId = resolveOwner(user, input.assigneeId);
    await validateOwner(this.database, assigneeId);
    await validateTargets(this.database, user, input);
    return this.database.task.create({
      data: { ...input, assigneeId, dueDate: new Date(input.dueDate) },
    });
  }

  async update(user: Account, id: string, input: TaskUpdate): Promise<Task> {
    const task = await this.get(user, id);
    if (input.assigneeId !== undefined)
      await validateOwner(this.database, resolveOwner(user, input.assigneeId));
    const links = {
      leadId: input.leadId === undefined ? task.leadId : input.leadId,
      contactId:
        input.contactId === undefined ? task.contactId : input.contactId,
      dealId: input.dealId === undefined ? task.dealId : input.dealId,
    };
    if (!links.leadId && !links.contactId && !links.dealId)
      throw new BadRequestException("Link the task to a lead, contact or deal");
    await validateTargets(this.database, user, input);
    return this.database.task.update({
      where: { ...taskScope(user), id },
      data: {
        ...input,
        dueDate: input.dueDate ? new Date(input.dueDate) : undefined,
      },
    });
  }

  changeStatus(user: Account, id: string, input: StatusInput): Promise<Task> {
    return this.database.task.update({
      where: { ...taskScope(user), id },
      data: { status: input.status },
    });
  }

  async archive(user: Account, id: string): Promise<void> {
    await this.database.task.update({
      where: { ...taskScope(user), id },
      data: { archivedAt: new Date() },
    });
  }
}

@Injectable()
class ActivitiesService {
  constructor(private readonly database: Database) {}

  private async assertParent(
    user: Account,
    target: ActivityTarget,
  ): Promise<void> {
    const record =
      "leadId" in target
        ? await this.database.lead.findFirst({
            where: { id: target.leadId, archivedAt: null, ...ownedBy(user) },
            select: { id: true },
          })
        : await this.database.deal.findFirst({
            where: { ...dealScope(user), id: target.dealId },
            select: { id: true },
          });
    if (!record) throw new NotFoundException("Activity parent not found");
  }

  async list(
    user: Account,
    target: ActivityTarget,
    query: PageQuery,
  ): Promise<Page<Activity>> {
    await this.assertParent(user, target);
    const where = {
      ...target,
      note: query.search
        ? { contains: query.search, mode: "insensitive" as const }
        : undefined,
    };
    const [items, total] = await this.database.$transaction(
      [
        this.database.activity.findMany({
          where,
          include: { author: { select: { id: true, name: true } } },
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          ...pageValues(query),
        }),
        this.database.activity.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return pageResult(items, total, query);
  }

  async create(
    user: Account,
    target: ActivityTarget,
    input: NoteInput,
  ): Promise<Activity> {
    await this.assertParent(user, target);
    return this.database.activity.create({
      data: { ...target, authorId: user.id, note: input.note },
    });
  }
}

@ApiTags("tasks")
@ApiBearerAuth()
@Controller("tasks")
class TasksController {
  constructor(private readonly tasks: TaskService) {}

  @Get()
  list(
    @CurrentUser() user: Account,
    @Query() query: TaskQuery,
  ): Promise<Page<Task>> {
    return this.tasks.list(user, query);
  }

  @Post()
  create(
    @CurrentUser() user: Account,
    @Body() input: TaskInput,
  ): Promise<Task> {
    return this.tasks.create(user, input);
  }

  @Get(":id")
  get(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<Task> {
    return this.tasks.get(user, id);
  }

  @Patch(":id")
  update(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: TaskUpdate,
  ): Promise<Task> {
    return this.tasks.update(user, id, input);
  }

  @Patch(":id/status")
  changeStatus(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: StatusInput,
  ): Promise<Task> {
    return this.tasks.changeStatus(user, id, input);
  }

  @Delete(":id")
  @HttpCode(204)
  archive(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.tasks.archive(user, id);
  }
}

@ApiTags("activities")
@ApiBearerAuth()
@Controller()
class ActivitiesController {
  constructor(private readonly activities: ActivitiesService) {}

  @Get("leads/:id/activities")
  listLead(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Query() query: PageQuery,
  ): Promise<Page<Activity>> {
    return this.activities.list(user, { leadId: id }, query);
  }

  @Post("leads/:id/activities")
  addLead(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: NoteInput,
  ): Promise<Activity> {
    return this.activities.create(user, { leadId: id }, input);
  }

  @Get("deals/:id/activities")
  listDeal(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Query() query: PageQuery,
  ): Promise<Page<Activity>> {
    return this.activities.list(user, { dealId: id }, query);
  }

  @Post("deals/:id/activities")
  addDeal(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: NoteInput,
  ): Promise<Activity> {
    return this.activities.create(user, { dealId: id }, input);
  }
}

@Module({
  controllers: [TasksController, ActivitiesController],
  providers: [TaskService, ActivitiesService],
})
export class FollowUpModule {}
