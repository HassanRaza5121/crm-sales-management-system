import { Controller, Get, Module } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { DatabaseModule } from "./database";
import { AuthModule, Public } from "./auth";
import { UsersModule } from "./users";
import { LeadsModule } from "./leads";
import { DirectoryModule } from "./directory";
import { DealsModule } from "./deals";
import { FollowUpModule } from "./tasks";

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
  ],
  controllers: [HealthController],
})
export class AppModule {}
