import { Lead, LeadStatus, Priority } from "@prisma/client";

const progress: Record<LeadStatus, number> = {
  NEW: 0,
  CONTACTED: 15,
  QUALIFIED: 35,
  CONVERTED: 50,
  LOST: 0,
};
const priorities: Record<Priority, number> = { LOW: 5, MEDIUM: 15, HIGH: 25 };

export interface LeadScore {
  score: number;
  factors: { reason: string; points: number }[];
}

export function scoreLead(
  lead: Pick<Lead, "status" | "priority" | "email" | "phone" | "companyId">,
): LeadScore {
  if (lead.status === LeadStatus.LOST)
    return { score: 0, factors: [{ reason: "Lead marked lost", points: 0 }] };
  const factors = [
    {
      reason: `Status ${lead.status.toLowerCase()}`,
      points: progress[lead.status],
    },
    {
      reason: `Priority ${lead.priority.toLowerCase()}`,
      points: priorities[lead.priority],
    },
    {
      reason: lead.email?.trim() ? "Email on file" : "Missing email",
      points: lead.email?.trim() ? 10 : 0,
    },
    {
      reason: lead.phone?.trim() ? "Phone on file" : "Missing phone",
      points: lead.phone?.trim() ? 10 : 0,
    },
    {
      reason: lead.companyId ? "Company linked" : "No linked company",
      points: lead.companyId ? 5 : 0,
    },
  ];
  return {
    score: factors.reduce((sum, factor) => sum + factor.points, 0),
    factors,
  };
}
