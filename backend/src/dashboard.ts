import {
  BadRequestException,
  Controller,
  Get,
  Injectable,
  Module,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import {
  DealStage,
  LeadStatus,
  Prisma,
  Role,
  TaskStatus,
} from "@prisma/client";
import { IsOptional, Matches } from "class-validator";
import { Account, CurrentUser } from "./auth";
import { Database } from "./database";
import { ownedBy } from "./leads";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

class DashboardQuery {
  @ApiPropertyOptional({ format: "date" })
  @IsOptional()
  @Matches(datePattern)
  from?: string;

  @ApiPropertyOptional({ format: "date" })
  @IsOptional()
  @Matches(datePattern)
  to?: string;
}

interface Range {
  from: string;
  to: string;
  start: Date;
  endExclusive: Date;
}
interface Metrics {
  totalLeads: number;
  leadsByStatus: Record<LeadStatus, number>;
  openDeals: number;
  openPipelineValue: string;
  wonDealValue: string;
  pendingTasks: number;
  overdueTasks: number;
}
type Representative = { id: string; name: string; active: boolean } & Omit<
  Metrics,
  "leadsByStatus"
>;

function parseDate(value: string): Date {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value ||
    value < "0001-01-01"
  ) {
    throw new BadRequestException(
      "Use valid calendar dates in YYYY-MM-DD format",
    );
  }
  return date;
}

export function dateRange(query: DashboardQuery, now: Date): Range {
  const to = query.to ?? now.toISOString().slice(0, 10);
  const end = parseDate(to);
  const endExclusive = new Date(end.getTime() + 86_400_000);
  const from =
    query.from ??
    new Date(end.getTime() - 29 * 86_400_000).toISOString().slice(0, 10);
  const start = parseDate(from);
  if (start > end)
    throw new BadRequestException(
      "The start date must be on or before the end date",
    );
  return { from, to, start, endExclusive };
}

function money(value: Prisma.Decimal | null | undefined): string {
  return value?.toFixed(2) ?? "0.00";
}

@Injectable()
class DashboardRepository {
  constructor(readonly database: Database) {}

  async read(
    user: Account,
    range: Range,
    now: Date,
  ): Promise<{
    metrics: Metrics;
    representatives: Representative[] | undefined;
  }> {
    const leadWhere = { archivedAt: null, ...ownedBy(user) };
    const openWhere = {
      archivedAt: null,
      ...ownedBy(user),
      stage: { notIn: [DealStage.WON, DealStage.LOST] },
    };
    const wonWhere = {
      archivedAt: null,
      ...ownedBy(user),
      stage: DealStage.WON,
      wonAt: { gte: range.start, lt: range.endExclusive },
    };
    const pendingWhere = {
      archivedAt: null,
      status: TaskStatus.PENDING,
      assigneeId: user.role === Role.REP ? user.id : undefined,
    };
    const overdueWhere = { ...pendingWhere, dueDate: { lt: now } };

    return this.database.$transaction(
      async (tx) => {
        const [statuses, open, won, pendingTasks, overdueTasks] =
          await Promise.all([
            tx.lead.groupBy({
              by: ["status"],
              where: leadWhere,
              _count: { _all: true },
            }),
            tx.deal.aggregate({
              where: openWhere,
              _sum: { value: true },
              _count: { _all: true },
            }),
            tx.deal.aggregate({ where: wonWhere, _sum: { value: true } }),
            tx.task.count({ where: pendingWhere }),
            tx.task.count({ where: overdueWhere }),
          ]);

        const leadsByStatus: Record<LeadStatus, number> = {
          NEW: 0,
          CONTACTED: 0,
          QUALIFIED: 0,
          CONVERTED: 0,
          LOST: 0,
        };
        for (const status of statuses)
          leadsByStatus[status.status] = status._count._all;
        const metrics = {
          totalLeads: statuses.reduce(
            (total, status) => total + status._count._all,
            0,
          ),
          leadsByStatus,
          openDeals: open._count._all,
          openPipelineValue: money(open._sum.value),
          wonDealValue: money(won._sum.value),
          pendingTasks,
          overdueTasks,
        };
        if (user.role === Role.REP)
          return { metrics, representatives: undefined };

        const [
          representatives,
          leadGroups,
          openGroups,
          wonGroups,
          pendingGroups,
          overdueGroups,
        ] = await Promise.all([
          tx.user.findMany({
            where: { role: Role.REP },
            select: { id: true, name: true, active: true },
            orderBy: [{ name: "asc" }, { id: "asc" }],
          }),
          tx.lead.groupBy({
            by: ["ownerId"],
            where: leadWhere,
            _count: { _all: true },
          }),
          tx.deal.groupBy({
            by: ["ownerId"],
            where: openWhere,
            _count: { _all: true },
            _sum: { value: true },
          }),
          tx.deal.groupBy({
            by: ["ownerId"],
            where: wonWhere,
            _sum: { value: true },
          }),
          tx.task.groupBy({
            by: ["assigneeId"],
            where: pendingWhere,
            _count: { _all: true },
          }),
          tx.task.groupBy({
            by: ["assigneeId"],
            where: overdueWhere,
            _count: { _all: true },
          }),
        ]);
        const leads = new Map(
          leadGroups.map((group) => [group.ownerId, group._count._all]),
        );
        const openDeals = new Map(
          openGroups.map((group) => [group.ownerId, group]),
        );
        const wonDeals = new Map(
          wonGroups.map((group) => [group.ownerId, group._sum.value]),
        );
        const pending = new Map(
          pendingGroups.map((group) => [group.assigneeId, group._count._all]),
        );
        const overdue = new Map(
          overdueGroups.map((group) => [group.assigneeId, group._count._all]),
        );
        return {
          metrics,
          representatives: representatives.map((rep) => ({
            ...rep,
            totalLeads: leads.get(rep.id) ?? 0,
            openDeals: openDeals.get(rep.id)?._count._all ?? 0,
            openPipelineValue: money(openDeals.get(rep.id)?._sum.value),
            wonDealValue: money(wonDeals.get(rep.id)),
            pendingTasks: pending.get(rep.id) ?? 0,
            overdueTasks: overdue.get(rep.id) ?? 0,
          })),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}

@Injectable()
class DashboardService {
  constructor(private readonly repository: DashboardRepository) {}

  async get(
    user: Account,
    query: DashboardQuery,
  ): Promise<
    Metrics & {
      wonRange: Pick<Range, "from" | "to">;
      representatives?: Representative[];
    }
  > {
    const now = new Date();
    const range = dateRange(query, now);
    const { metrics, representatives } = await this.repository.read(
      user,
      range,
      now,
    );
    return {
      ...metrics,
      wonRange: { from: range.from, to: range.to },
      representatives,
    };
  }
}

@ApiBearerAuth()
@ApiTags("dashboard")
@Controller("dashboard")
class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  summary(
    @CurrentUser() user: Account,
    @Query() query: DashboardQuery,
  ): ReturnType<DashboardService["get"]> {
    return this.dashboard.get(user, query);
  }
}

@Module({
  controllers: [DashboardController],
  providers: [DashboardRepository, DashboardService],
})
export class DashboardModule {}
