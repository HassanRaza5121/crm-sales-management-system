"use client";

import { LeadAssistant } from "./assistant";
import { SalesDetail } from "./workflow";

export function LeadDetail({ id }: { id: string }) {
  return (
    <SalesDetail
      resource="leads"
      id={id}
      assistant={(item) => <LeadAssistant key={item.id} leadId={item.id} />}
    />
  );
}
