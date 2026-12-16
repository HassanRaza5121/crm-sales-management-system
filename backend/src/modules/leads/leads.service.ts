import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Lead, LeadStatus, Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { Page } from "../../validation";
import { Account } from "../auth/auth";
import { validateDirectoryLinks } from "../directory/directory";
import { notify } from "../notifications/notifications";
import { LeadScore, scoreLead } from "./lead-score";

import { CreateLead, LeadQuery, UpdateLead } from "./leads.dto";
import { LeadDetail, LeadRepository } from "./leads.repository";
import { resolveOwner, validateOwner } from "./ownership";
import { scheduleQualification } from "./qualification";
@Injectable()
export class LeadsService {
  constructor(private readonly records: LeadRepository) {}

  list(user: Account, query: LeadQuery): Promise<Page<Lead>> {
    return this.records.list(user, query);
  }

  async get(
    user: Account,
    id: string,
  ): Promise<LeadDetail & { leadScore: LeadScore }> {
    const lead = await this.records.find(user, id);
    if (!lead) throw new NotFoundException("Lead not found");
    return { ...lead, leadScore: scoreLead(lead) };
  }

  async create(user: Account, input: CreateLead): Promise<Lead> {
    const ownerId = resolveOwner(user, input.ownerId);
    const database = this.records.database;
    await validateOwner(database, ownerId);
    return database.$transaction(async (tx) => {
      await validateDirectoryLinks(tx, user, input);
      const lead = await tx.lead.create({
        data: {
          ...input,
          email: input.email?.toLowerCase() ?? input.email,
          ownerId,
        },
      });
      if (lead.status === LeadStatus.QUALIFIED)
        await scheduleQualification(tx, lead);
      if (ownerId !== user.id)
        await notify(tx, {
          recipientId: ownerId,
          kind: "LEAD_ASSIGNED",
          recordId: lead.id,
          eventKey: `lead-created:${lead.id}`,
        });
      return lead;
    });
  }

  async update(user: Account, id: string, input: UpdateLead): Promise<Lead> {
    const database = this.records.database;
    if (input.ownerId !== undefined)
      await validateOwner(database, resolveOwner(user, input.ownerId));
    const where = { ...this.records.where(user, id), id };
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await database.$transaction(
          async (tx) => {
            const previous = await tx.lead.findFirst({
              where,
              select: {
                status: true,
                ownerId: true,
                companyId: true,
                contactId: true,
              },
            });
            if (!previous) throw new NotFoundException("Lead not found");
            await validateDirectoryLinks(tx, user, input, previous);
            const lead = await tx.lead.update({
              where,
              data: {
                ...input,
                email: input.email?.toLowerCase() ?? input.email,
              },
            });
            if (
              previous.status !== LeadStatus.QUALIFIED &&
              lead.status === LeadStatus.QUALIFIED
            ) {
              await scheduleQualification(tx, lead);
            }
            if (previous.ownerId !== lead.ownerId && lead.ownerId !== user.id) {
              await notify(tx, {
                recipientId: lead.ownerId,
                kind: "LEAD_ASSIGNED",
                recordId: lead.id,
                eventKey: randomUUID(),
              });
            }
            return lead;
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch (error) {
        if (
          !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          error.code !== "P2034"
        )
          throw error;
      }
    }
    throw new ConflictException("Lead changed. Reload the lead and try again");
  }

  async archive(user: Account, id: string): Promise<void> {
    await this.records.database.lead.update({
      where: { ...this.records.where(user, id), id },
      data: { archivedAt: new Date() },
    });
  }
}
