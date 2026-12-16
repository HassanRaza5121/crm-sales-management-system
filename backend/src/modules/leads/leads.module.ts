import { Module } from "@nestjs/common";

import { LeadsController } from "./leads.controller";
import { LeadRepository } from "./leads.repository";
import { LeadsService } from "./leads.service";

@Module({
  controllers: [LeadsController],
  providers: [LeadRepository, LeadsService],
  exports: [LeadsService],
})
export class LeadsModule {}
