import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "../server/index.js";

const key = randomUUID();
const server = createServer(":memory:", key);
server.listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port;

async function seed() {
  let event;
  async function send(cmd, token = key) {
    const response = await fetch(base + "/api", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requestId: randomUUID(),
        eventId: event?.id,
        version: event?.version,
        ...cmd,
      }),
    });
    const data = await response.json();
    assert.ok(response.ok, data.error);
    event = data.events.at(-1);
  }
  await send({ type: "create", name: "Food distribution", venue: "Gym" });
  const zones = ["Sorting", "Packing"].map((name, i) => ({
    id: randomUUID(),
    name,
    kind: "station",
    x: 100 + i * 400,
    y: 100,
    w: 300,
    h: 200,
    directions: "Look for the " + name + " sign",
    access: "North door",
  }));
  await send({ type: "draft", zones });
  await send({ type: "publish" });
  await send({
    type: "block",
    name: "Morning",
    start: "2027-04-01T09:00",
    end: "2027-04-01T11:00",
  });
  for (const [index, zone] of zones.entries()) {
    await send({
      type: "job",
      zoneId: zone.id,
      blockId: event.blocks[0].id,
      role: "Helper",
      instructions: "Label boxes",
      required: 1,
    });
    await send({ type: "person", name: index ? "Sam" : "Alex" });
    await send({
      type: "assign",
      personId: event.people[index].id,
      jobId: event.jobs[index].id,
    });
  }
  const [alex, sam] = event.people;
  await send(
    {
      type: "status",
      assignmentId: event.assignments[1].id,
      revision: 1,
      status: "unavailable",
    },
    sam.id + "." + sam.key,
  );
  return alex;
}

const button = (page, name) => page.getByRole("button", { name, exact: true });
const see = (page, text) => page.getByText(text).first().waitFor();
async function login(page, person) {
  page.setDefaultTimeout(10000);
  await page.goto(base);
  if (person) {
    await button(page, "Volunteer").click();
    await page.getByLabel("Volunteer ID").fill(person.id);
  }
  await page.getByLabel("Access key").fill(person?.key ?? key);
  await button(page, "Sign in").press("Enter");
}

async function exercise(browser) {
  const alex = await seed();
  const admin = await browser.newPage();
  const mobile = await browser.newPage({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  });
  await login(admin);
  await see(admin, "Station coverage");
  const created = await fetch(base + "/api", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      type: "create",
      requestId: randomUUID(),
      name: "Concurrent event",
      venue: "Hall",
    }),
  });
  assert.ok(created.ok);
  await login(mobile, alex);
  await see(mobile, "Look for the Sorting sign");
  assert.ok(
    await mobile.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const guide = button(mobile, "View venue map");
  await guide.focus();
  const position = await mobile.evaluate(() => scrollY);
  await guide.press("Enter");
  await mobile
    .locator(".places")
    .getByRole("button", { name: "Packing" })
    .press("Enter");
  assert.equal(await mobile.locator(".place h3").innerText(), "Packing");
  await mobile.keyboard.press("Escape");
  assert(await guide.evaluate((el) => document.activeElement === el));
  assert.equal(await mobile.evaluate(() => scrollY), position);
  const ack = button(mobile, "Acknowledge assignment");
  await ack.press("Enter");
  await ack.waitFor({ state: "hidden" });
  await mobile.getByText("Report an issue").press("Enter");
  await mobile.getByLabel("Note").fill("Boxes needed");
  await button(mobile, "Send request").press("Enter");
  await see(admin, "Boxes needed");
  await admin
    .getByRole("option", { name: "Concurrent event" })
    .waitFor({ state: "attached" });
  await admin.locator("table").getByRole("button", { name: "Packing" }).click();
  await admin.getByLabel("Move to Packing").selectOption({ index: 1 });
  await see(admin, "Planned 1 → 0");
  await see(admin, "Planned 0 → 1");
  const start = Date.now();
  await button(admin, "Confirm move").click();
  await see(mobile, "Look for the Packing sign");
  console.log("Move to mobile update (ms)", Date.now() - start);
  await ack.press("Enter");
  await ack.waitFor({ state: "hidden" });
  await mobile.getByRole("button", { name: /arriv/i }).press("Enter");
  await admin
    .locator("tr")
    .filter({ hasText: "Packing" })
    .locator("td")
    .last()
    .filter({ hasText: /^1$/ })
    .waitFor();
  await button(admin, "Acknowledge request").click();
  await button(admin, "Resolve").click();
  await see(admin, "0 open");
  await button(admin, "Reports").click();
  await see(admin, "120 scheduled minutes · 1 reported arrivals");
  await see(admin, "1 resolved of 1 issues");
  await admin.getByLabel("Station").selectOption({ label: "Sorting" });
  await see(admin, "0 scheduled minutes · 0 reported arrivals");
  await see(admin, "1 resolved of 1 issues");
  await admin.getByLabel("Station").selectOption({ label: "Packing" });
  await see(admin, "120 scheduled minutes · 1 reported arrivals");
  await see(admin, "0 resolved of 0 issues");

  await mobile.context().setOffline(true);
  const warning = mobile.getByRole("alert").first();
  await warning.waitFor();
  await mobile.context().setOffline(false);
  await warning.waitFor({ state: "hidden" });
  await mobile.reload();
  await see(mobile, "Look for the Packing sign");
  console.log(
    "Passed desktop and mobile coordination, report reconciliation and offline recovery",
  );
}

async function design(browser) {
  const page = await browser.newPage();
  page.on("dialog", (d) => d.accept());
  await login(page);
  await button(page, "New event").click();
  await page.getByLabel("Event name").fill("Community drive");
  await page.getByLabel("Venue name").fill("Gym");
  await button(page, "Create event").click();
  for (let i = 1; i <= 5; i++) {
    await button(page, "Add station").click();
    await page.getByLabel("Directions").fill("Enter door " + i);
  }
  await button(page, "Zoom in").press("Enter");
  await see(page, "150%");
  await button(page, "Fit plan").click();
  const shape = page.locator(".map g").last();
  const box = await shape.boundingBox();
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 40, box.y + 40, { steps: 5 });
  await page.mouse.up();
  const left = await page.getByLabel("Left", { exact: true }).inputValue();
  assert.ok(Number(left) > 35);
  await page.getByLabel("Reference photo").setInputFiles({
    name: "station.png",
    mimeType: "image/png",
    buffer: await page.locator(".map").screenshot(),
  });
  await page
    .getByLabel("Photo description")
    .fill("Station layout at the entrance");
  // Drop only the response after the real server commits the draft.
  let dropped = false;
  await page.route("**/api", async (route) => {
    if (!dropped && route.request().method() === "POST") {
      const res = await route.fetch();
      assert.equal(res.status(), 200);
      dropped = true;
      return route.abort();
    }
    await route.continue();
  });
  await button(page, "Save draft").click();
  await button(page, "Retry change").click();
  await see(page, "Private draft");
  await button(page, "Preview map").click();
  await button(page, "Publish map").click();
  await see(page, "Published map");
  await page.reload();
  await see(page, "Station coverage");
  assert.equal(await page.locator("tbody tr").count(), 5);
  await button(page, "Venue").click();
  await page
    .locator(".editor-grid .row")
    .getByRole("button", { name: "Station 5" })
    .click();
  assert.equal(
    await page.getByLabel("Left", { exact: true }).inputValue(),
    left,
  );
  await shape.press("Enter");
  const name = page.getByLabel("Name", { exact: true });
  await name.fill("Discard this edit");
  await name.press("Escape");
  assert.equal(await name.inputValue(), "Station 5");
  await page.getByLabel("Access notes").fill("West ramp");
  await button(page, "Preview map").click();
  await button(page, "Save draft").click();
  await see(page, "Private draft");
  await page.reload();
  await button(page, "Venue").click();
  await shape.press("Enter");
  assert.equal(await page.getByLabel("Access notes").inputValue(), "West ramp");
  await button(page, "Schedule").click();
  await page.getByLabel("Block name").fill("Evening");
  await page.getByLabel("Starts (UTC)").fill("2027-05-01T23:30");
  await page.getByLabel("Ends (UTC)").fill("2027-05-02T01:00");
  await button(page, "Add block").click();
  await page.getByLabel("Role").fill("Host");
  await button(page, "Add opportunity").click();
  await page.getByLabel("Volunteer name").fill("Ari");
  await see(page, "0 assigned of 1 required");
  await button(page, "Enroll volunteer").click();
  await page.locator("select[name=personId]").selectOption({ label: "Ari" });
  await button(page, "Assign").click();
  await see(page, "1 assigned of 1 required");
  await button(page, "Preview").click();
  await see(page, "Enter door 1");
  await page.close();
  console.log(
    "Passed create, five stations, photo, lost save response, publish, reload, scheduling and preview",
  );
}
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  });
  await design(browser);
  await exercise(browser);
} finally {
  await browser?.close();
  server.close();
}
