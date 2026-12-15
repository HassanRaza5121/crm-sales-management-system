# Demo walkthrough

Use a freshly seeded local demo database and a backend Gemini key. Follow the setup in the [README](../README.md).

1. Sign in as the seeded administrator. Open Dashboard and show the lead count, pipeline value, won value and per-representative metrics.
2. Create a company and a contact linked to that company. Create a lead with both links and assign it to Alex Rivera. Find it using search, then open its detail and add a note.
3. Set the lead to Qualified. Open the generated task from the lead detail and check its owner and two-day due date. Return the lead to Contacted and qualify it again. Check that the original task remains the only automated follow-up for the lead.
4. Open the lead and create a deal with a value and a close date. Advance through In Discussion, Proposal, Negotiation and Won. Show the stage history and each change's author.
5. Add a follow-up task to the deal, open it, and mark it Completed. Check the Tasks filters for upcoming or overdue pending work.
6. Return to Dashboard. Verify the won revenue includes the deal for a date range covering today's UTC date and excludes it outside that range.
7. On the lead detail, generate a Gemini summary and an email draft. Edit the subject or message and copy the draft. Show how the results can be regenerated.
8. Sign out, then sign in as Alex. Verify the assigned lead is visible and the dashboard shows personal metrics. Open Sam's seed lead using a URL copied from the admin account and check that access is blocked.
9. Sign back in as the administrator and deactivate a demo representative. Confirm the inactive account receives an authentication error. Reactivate the account if you want to rerun the demo.
