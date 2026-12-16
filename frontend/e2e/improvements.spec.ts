import { expect, test } from "@playwright/test";

test("imports scored leads and moves a deal with the accessible board controls", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(process.env.CRM_E2E_EMAIL!);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.CRM_E2E_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "Weekly sales trends" }),
  ).toBeVisible();

  await page
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("link", { name: "Leads", exact: true })
    .click();
  await page.getByRole("button", { name: "Import CSV" }).click();
  const dialog = page.getByRole("dialog");
  const fixture = `CSV Browser Fixture ${Date.now()}`;
  await dialog.getByLabel("CSV file").setInputFiles({
    name: "leads.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      `name,priority,email\n${fixture},HIGH,csv-${Date.now()}@example.test\n`,
    ),
  });
  await dialog.getByRole("button", { name: "Validate file" }).click();
  await expect(dialog.getByText("1 valid record")).toBeVisible();
  await dialog.getByRole("button", { name: "Import leads" }).click();
  await page.getByRole("searchbox", { name: "Search leads" }).fill(fixture);
  await page.getByRole("link", { name: fixture, exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Lead score", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("35 / 100")).toBeVisible();

  await page.getByRole("link", { name: "Leads", exact: true }).first().click();
  const exportButton = page.getByRole("button", { name: "Export CSV" });
  await page.getByRole("searchbox", { name: "Search leads" }).fill(fixture);
  const request = page.waitForRequest((request) =>
    new URL(request.url()).pathname.endsWith("/lead-csv"),
  );
  const download = page.waitForEvent("download");
  await exportButton.click();
  expect(new URL((await request).url()).searchParams.get("search")).toBe(
    fixture,
  );
  expect((await download).suggestedFilename()).toBe("relay-leads.csv");

  await page
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("link", { name: "Deals", exact: true })
    .click();
  await page.getByRole("link", { name: "Board", exact: true }).click();
  const board = page.getByRole("region", { name: "Deal pipeline board" });
  const proposal = board
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: /^Proposal/ }) });
  const deal = "Juniper onboarding";
  await board
    .getByRole("combobox", { name: `Move ${deal}` })
    .selectOption("PROPOSAL");
  await expect(proposal.getByRole("link", { name: deal })).toBeVisible();
  await proposal.getByRole("link", { name: deal }).click();
  await expect(
    page.getByRole("link", { name: "Follow up on the proposal" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Account settings" }).click();
  await expect(
    page.getByRole("heading", { name: "Change password" }),
  ).toBeVisible();
});
