import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { Role } from "@prisma/client";
import { Database } from "../../database";
import { Account } from "../auth/auth";

export function ownedBy(user: Account): { ownerId?: string } {
  return user.role === Role.REP ? { ownerId: user.id } : {};
}

export function resolveOwner(user: Account, requested?: string): string {
  if (user.role === Role.REP && requested !== undefined)
    throw new ForbiddenException("Only administrators assign records");
  return requested ?? user.id;
}

export async function validateOwner(
  database: Pick<Database, "user">,
  id: string,
): Promise<void> {
  const owner = await database.user.findFirst({
    where: { id, active: true },
    select: { id: true },
  });
  if (!owner) throw new BadRequestException("Assigned user must be active");
}
