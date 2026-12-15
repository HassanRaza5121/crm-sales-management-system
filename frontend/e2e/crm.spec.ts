import { expect, test, type Page } from "@playwright/test";

const email = process.env.CRM_E2E_EMAIL;
const password = process.env.CRM_E2E_PASSWORD;
if (!email || !password)
  throw new Error(
    "Set CRM_E2E_EMAIL and CRM_E2E_PASSWORD to a seeded administrator",
  );

async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email!);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

test("guards workspace routes and clears login state on logout", async ({
  page,
}) => {
  await page.goto("/deals");
  await expect(page).toHaveURL(/\/login$/);
  await login(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("qualifies a lead, completes the generated work and archives the lead", async ({
  page,
}) => {
  await login(page);
  await page.getByRole("link", { name: "Leads", exact: true }).click();
  await page.getByRole("button", { name: "New lead" }).click();
  const dialog = page.getByRole("dialog");
  const lead = `Browser fixture ${Date.now()}`;
  await dialog.getByLabel("Name", { exact: true }).fill(lead);
  await dialog.getByRole("button", { name: "Create lead" }).click();
  await expect(
    page.getByRole("status").getByText("Lead created"),
  ).toBeVisible();
  await page.getByRole("searchbox", { name: "Search leads" }).fill(lead);
  await page.getByRole("link", { name: lead, exact: true }).click();
  await expect(page.getByRole("heading", { name: lead })).toBeVisible();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await dialog.getByLabel("Status", { exact: true }).selectOption("QUALIFIED");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await page
    .getByRole("link", { name: "Follow up with qualified lead" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Follow up with qualified lead" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Complete", exact: true }).click();
  await expect(
    page.getByText("Completed", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await dialog.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await page.getByRole("link", { name: "Leads", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search leads" }).fill(lead);
  await page.getByRole("link", { name: lead, exact: true }).click();
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await dialog.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(page).toHaveURL(/\/leads$/);
});

test("regenerates a summary, edits a draft, and handles assistant failure", async ({
  page,
}) => {
  await login(page);
  await page.goto("/leads/41c029ae-a786-43bb-9437-6fbd97df1f5a");
  let summaries = 0;
  await page.route("**/ai/summary", async (route) => {
    summaries++;
    if (summaries === 3)
      await route.fulfill({
        status: 502,
        json: { message: "Assistant unavailable" },
      });
    else
      await route.fulfill({
        json: { summary: `Summary version ${summaries}` },
      });
  });
  await page.route("**/ai/email-draft", async (route) => {
    await route.fulfill({
      json: {
        subject: "Onboarding",
        body: "Hello Taylor, can we set up a call?",
      },
    });
  });
  await page.getByRole("button", { name: "Generate summary" }).click();
  await expect(page.getByText("Summary version 1")).toBeVisible();
  await page.getByRole("button", { name: "Regenerate summary" }).click();
  await expect(page.getByText("Summary version 2")).toBeVisible();
  await page.getByRole("button", { name: "Draft email" }).click();
  await expect(page.getByLabel("Subject")).toHaveValue("Onboarding");
  await page.getByLabel("Subject").fill("Updated subject");
  await expect(page.getByLabel("Subject")).toHaveValue("Updated subject");
  await page.getByRole("button", { name: "Regenerate summary" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "temporarily unavailable" }),
  ).toBeVisible();
});
