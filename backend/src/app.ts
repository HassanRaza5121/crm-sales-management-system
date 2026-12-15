import { Controller, Get, Module } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { DatabaseModule } from "./database";
import { AuthModule, Public } from "./auth";
import { UsersModule } from "./users";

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
  imports: [DatabaseModule, AuthModule, UsersModule],
  controllers: [HealthController],
})
export class AppModule {}
