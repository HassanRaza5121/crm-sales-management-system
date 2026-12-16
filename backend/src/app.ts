import { Controller, Get, Module } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { DatabaseModule } from "./database";
import { AuthModule, Public } from "./modules/auth/auth";
import { UsersModule } from "./modules/auth/users";
import { LeadsModule } from "./modules/leads/leads.module";
import { DirectoryModule } from "./modules/directory/directory";
import { DealsModule } from "./modules/deals/deals";
import { FollowUpModule } from "./modules/tasks/tasks";
import { DashboardModule } from "./modules/reporting/dashboard";
import { AiModule } from "./modules/ai/ai";
import { NotificationsModule } from "./modules/notifications/notifications";
import { LeadCsvModule } from "./modules/leads/lead-csv";

@ApiTags("health")
@Controller("health")
export class HealthController {
  @Public()
  @Get()
  check(): { status: string } {
    return { status: "ok" };
  }
}

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    UsersModule,
    LeadsModule,
    DirectoryModule,
    DealsModule,
    FollowUpModule,
    DashboardModule,
    AiModule,
    NotificationsModule,
    LeadCsvModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
