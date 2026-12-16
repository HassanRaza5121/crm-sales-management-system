import {
  Controller,
  Get,
  HttpCode,
  Injectable,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Account, CurrentUser } from "../auth/auth";
import { Database } from "../../database";
import { Page, PageQuery, pageResult, pageValues } from "../../validation";
import { Notification, Prisma } from "@prisma/client";

export async function notify(
  tx: Prisma.TransactionClient,
  data: Prisma.NotificationCreateManyInput,
): Promise<void> {
  await tx.notification.createMany({ data, skipDuplicates: true });
}

type Notice = Pick<
  Notification,
  "id" | "kind" | "recordId" | "readAt" | "createdAt"
>;
const notice = {
  id: true,
  kind: true,
  recordId: true,
  readAt: true,
  createdAt: true,
} satisfies Prisma.NotificationSelect;

@Injectable()
class NotificationService {
  constructor(private readonly db: Database) {}

  async list(
    user: Account,
    query: PageQuery,
  ): Promise<Page<Notice> & { unread: number }> {
    const where = { recipientId: user.id };
    const [items, total, unread] = await this.db.$transaction(
      [
        this.db.notification.findMany({
          where,
          ...pageValues(query),
          select: notice,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        }),
        this.db.notification.count({ where }),
        this.db.notification.count({ where: { ...where, readAt: null } }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return { ...pageResult(items, total, query), unread };
  }

  async markRead(user: Account, id?: string): Promise<void> {
    await this.db.notification.updateMany({
      where: { id, recipientId: user.id, readAt: null },
      data: { readAt: new Date() },
    });
  }
}

@ApiTags("notifications")
@ApiBearerAuth()
@Controller("notifications")
class NotificationController {
  constructor(private readonly service: NotificationService) {}

  @Get()
  list(
    @CurrentUser() user: Account,
    @Query() query: PageQuery,
  ): ReturnType<NotificationService["list"]> {
    return this.service.list(user, query);
  }

  @Patch("read")
  @HttpCode(204)
  readAll(@CurrentUser() user: Account): Promise<void> {
    return this.service.markRead(user);
  }

  @Patch(":id/read")
  @HttpCode(204)
  read(
    @CurrentUser() user: Account,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.markRead(user, id);
  }
}

@Module({
  controllers: [NotificationController],
  providers: [NotificationService],
})
export class NotificationsModule {}
