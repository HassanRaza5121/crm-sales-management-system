"use client";

import { LeadAssistant } from "./assistant";
import { SalesDetail } from "@/features/sales/workflow";

export function LeadDetail({ id }: { id: string }) {
  return (
    <SalesDetail
      resource="leads"
      id={id}
      assistant={(item) => (
        <>
          {item.leadScore && (
            <section className="card detail-section feature-section">
              <div className="record-heading">
                <h2>Lead score</h2>
                <strong>{item.leadScore.score} / 100</strong>
              </div>
              <progress
                className="lead-score-progress"
                max={100}
                value={item.leadScore.score}
                aria-label="Lead score"
              />
              <ul className="feature-list">
                {item.leadScore.factors.map(({ reason, points }) => (
                  <li key={reason}>
                    <span>{reason}</span>
                    <strong>{points} pts</strong>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <LeadAssistant key={item.id} leadId={item.id} />
        </>
      )}
    />
  );
}
