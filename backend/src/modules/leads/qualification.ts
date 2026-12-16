import { Lead, Prisma } from "@prisma/client";

export function qualificationTask(lead: Lead): Prisma.TaskCreateManyInput {
  return {
    title: "Follow up with qualified lead",
    dueDate: new Date(Date.now() + 2 * 86_400_000),
    assigneeId: lead.ownerId,
    leadId: lead.id,
    automationKey: `lead-qualified:${lead.id}`,
  };
}

export async function scheduleQualification(
  tx: Prisma.TransactionClient,
  lead: Lead,
): Promise<void> {
  await tx.task.createMany({
    data: qualificationTask(lead),
    skipDuplicates: true,
  });
}
