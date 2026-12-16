import { Injectable } from "@nestjs/common";
import { Lead, Prisma, Role } from "@prisma/client";
import { Database } from "../../database";
import { Page, pageResult, pageValues } from "../../validation";
import { Account } from "../auth/auth";

import { LeadQuery } from "./leads.dto";
import { ownedBy } from "./ownership";
const detail = {
  company: true,
  contact: true,
  tasks: { where: { archivedAt: null }, orderBy: { dueDate: "asc" }, take: 20 },
  owner: { select: { id: true, name: true } },
  activities: {
    include: { author: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
    take: 20,
  },
  deals: {
    where: { archivedAt: null },
    orderBy: { createdAt: "desc" },
    take: 20,
  },
} satisfies Prisma.LeadInclude;

export type LeadDetail = Prisma.LeadGetPayload<{ include: typeof detail }>;

export function leadFilter(
  user: Account,
  query: LeadQuery,
): Prisma.LeadWhereInput {
  return {
    archivedAt: null,
    ...ownedBy(user),
    AND: [
      { status: query.status, source: query.source, ownerId: query.ownerId },
      query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { email: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {},
    ],
  };
}

@Injectable()
export class LeadRepository {
  constructor(readonly database: Database) {}

  where(user: Account, id?: string): Prisma.LeadWhereInput {
    return { id, archivedAt: null, ...ownedBy(user) };
  }

  async list(user: Account, query: LeadQuery): Promise<Page<Lead>> {
    const where = leadFilter(user, query);
    const [items, total] = await this.database.$transaction(
      [
        this.database.lead.findMany({
          include: { owner: { select: { id: true, name: true } } },
          where,
          orderBy: [{ [query.sort]: query.direction }, { id: "asc" }],
          ...pageValues(query),
        }),
        this.database.lead.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return pageResult(items, total, query);
  }

  find(user: Account, id: string): Promise<LeadDetail | null> {
    return this.database.lead.findFirst({
      where: this.where(user, id),
      include: {
        ...detail,
        tasks: {
          ...detail.tasks,
          where: {
            archivedAt: null,
            assigneeId: user.role === Role.REP ? user.id : undefined,
          },
        },
        deals: {
          ...detail.deals,
          where: { ...detail.deals.where, ...ownedBy(user) },
        },
      },
    });
  }
}
