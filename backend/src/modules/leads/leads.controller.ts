import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Lead } from "@prisma/client";
import { Page } from "../../validation";
import { Account, CurrentUser } from "../auth/auth";

import { CreateLead, LeadQuery, UpdateLead } from "./leads.dto";
import { LeadsService } from "./leads.service";
@ApiTags("leads")
@ApiBearerAuth()
@Controller("leads")
export class LeadsController {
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
  ): ReturnType<LeadsService["get"]> {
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
