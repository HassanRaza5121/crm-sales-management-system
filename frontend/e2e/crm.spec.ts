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
  await page.goto("/deals/board");
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel("Email address").fill(email!);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/deals\/board$/);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Deal pipeline" }),
  ).toBeVisible();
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
  const note = `Draft retention check ${Date.now()}`;
  await page.getByLabel("Activity note").fill(note);
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByText(note, { exact: true })).toBeVisible();
  await expect(page.getByLabel("Subject")).toHaveValue("Updated subject");
  await page.getByRole("button", { name: "Regenerate summary" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "temporarily unavailable" }),
  ).toBeVisible();
});

test("preserves a saved session through an API outage and retries", async ({
  page,
}) => {
  await login(page);
  await page.route("**/auth/me", (route) => route.fulfill({ status: 503 }));
  await page.reload();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "We couldn’t check your session" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.unroute("**/auth/me");
  await page.getByRole("button", { name: "Retry session check" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  await page.route("**/auth/me", (route) => route.fulfill({ status: 401 }));
  await page.reload();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.unroute("**/auth/me");
  await page.reload();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeEnabled();
});

test("keeps mobile navigation modal and restores focus on Escape", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await login(page);

  const open = page.getByRole("button", { name: "Open navigation" });
  await open.focus();
  await page.keyboard.press("Enter");
  const navigation = page.getByRole("dialog", { name: "Workspace navigation" });
  await expect(navigation).toBeVisible();
  await expect(
    navigation.getByRole("button", { name: "Close navigation" }),
  ).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(navigation.getByRole("link", { name: "Users" })).toBeFocused();
  for (let step = 0; step < 12; step++) {
    await page.keyboard.press("Tab");
    await expect(navigation.locator(":focus")).toHaveCount(1);
  }
  await page.keyboard.press("Escape");
  await expect(navigation).toBeHidden();
  await expect(open).toBeFocused();

  await open.click();
  await navigation.getByRole("link", { name: "Leads", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Leads", exact: true }),
  ).toBeVisible();
  await expect(navigation).toBeHidden();
});

test("shows archived directory names without links and pages through lead activity", async ({
  page,
}) => {
  const loginResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/auth/login") &&
      response.request().method() === "POST",
  );
  await login(page);
  const response = await loginResponse;
  const apiOrigin = response.url().slice(0, -"/auth/login".length);
  const { accessToken } = (await response.json()) as { accessToken: string };
  const headers = { Authorization: `Bearer ${accessToken}` };
  const suffix = Date.now();
  const companyName = `Activity history company ${suffix}`;
  const contactName = `Activity history contact ${suffix}`;

  async function create(path: string, data: Record<string, unknown>) {
    const result = await page.request.post(`${apiOrigin}${path}`, {
      headers,
      data,
    });
    expect(result.status()).toBe(201);
    return (await result.json()) as { id: string };
  }

  const company = await create("/companies", { name: companyName });
  const contact = await create("/contacts", {
    name: contactName,
    companyId: company.id,
  });
  const lead = await create("/leads", {
    name: `Activity history lead ${suffix}`,
    companyId: company.id,
    contactId: contact.id,
  });
  const deal = await create("/deals", {
    title: `Activity history deal ${suffix}`,
    leadId: lead.id,
    companyId: company.id,
    contactId: contact.id,
    expectedCloseDate: "2027-02-01",
    value: 100,
  });
  for (let number = 1; number <= 21; number++) {
    await create(`/leads/${lead.id}/activities`, {
      note: `History note ${number}`,
    });
  }

  await page.goto(`/leads/${lead.id}`);
  await expect(page.getByRole("link", { name: companyName })).toBeVisible();
  await expect(
    page.getByText("History note 21", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("History note 1", { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("History note 1", { exact: true })).toBeVisible();
  await page.getByLabel("Activity note").fill("Added from the older page");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(
    page.getByText("Added from the older page", { exact: true }),
  ).toBeVisible();

  for (const path of [`/contacts/${contact.id}`, `/companies/${company.id}`]) {
    const result = await page.request.delete(`${apiOrigin}${path}`, {
      headers,
    });
    expect(result.status()).toBe(204);
  }
  for (const path of [`/leads/${lead.id}`, `/deals/${deal.id}`]) {
    await page.goto(path);
    for (const name of [companyName, contactName]) {
      await expect(
        page.getByText(`${name} (archived)`, { exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name })).toHaveCount(0);
    }
  }
});
