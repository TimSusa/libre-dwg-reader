import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "playwright/test";

const fixturePath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../your-dwg-file.dwg",
);
const hasFixture = fs.existsSync(fixturePath);

test("loads Document DWG and exposes the reader panels without console errors", async ({
  page,
}) => {
  test.skip(!hasFixture, `Missing local DWG fixture: ${fixturePath}`);

  const sceneCount = (value: string | null) =>
    Number((value ?? "0").split(" ")[0]);
  const consoleErrors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });

  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(fixturePath);

  await expect(
    page.locator(".reader-toolbar .meta-pill").first(),
  ).toContainText("scene objects", {
    timeout: 20_000,
  });
  await expect(page.locator(".app-panel--debug")).toContainText("Millimeter");
  await expect(page.locator(".app-panel--debug")).toContainText("Blocks");
  const sidebarTabs = page.locator(".tab-row--sidebar");

  const circleStrokes = await page
    .locator('svg circle[fill="none"]')
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("stroke")),
    );
  expect(circleStrokes.length).toBeGreaterThan(0);
  expect(circleStrokes.some((stroke) => stroke === "#1f2933")).toBe(true);
  const baselineViewBox = await page.locator("svg").getAttribute("viewBox");

  await sidebarTabs
    .getByRole("button", { name: "Navigator", exact: true })
    .click();
  await expect(page.locator(".app-panel--sidebar")).toContainText("Document");
  await expect(page.locator(".app-panel--sidebar")).toContainText("Layouts");

  await page
    .locator(".app-panel--sidebar")
    .getByRole("button", { name: "Layout2 · metadata" })
    .click();
  await expect(page.locator(".reader-overlay-note").first()).toContainText(
    "Layout2",
  );
  await expect(page.locator(".reader-overlay-note--empty")).toContainText(
    "Plot metadata and extents are still shown.",
  );
  await expect(page.locator("svg .reader-layout-frame")).toHaveCount(1);

  await sidebarTabs
    .getByRole("button", { name: "Layers", exact: true })
    .click();
  const visibleEdgesRow = page
    .locator(".app-panel--sidebar .layer-row")
    .filter({ hasText: "Visible Edges(ISO)" })
    .first();
  await visibleEdgesRow.getByRole("button", { name: "Solo" }).click();
  await expect(page.locator(".filter-summary")).toContainText(
    "Layer solo: Visible Edges(ISO)",
  );
  await expect(page.locator(".filter-summary")).toContainText("Clear filters");
  const afterLayerSolo = await page
    .locator(".reader-toolbar .meta-pill")
    .first()
    .textContent();
  expect(sceneCount(afterLayerSolo)).toBeGreaterThan(0);
  await page
    .locator(".filter-summary")
    .getByRole("button", { name: "Clear filters" })
    .click();
  await expect(page.locator(".filter-summary")).toContainText(
    "No active filters.",
  );

  await sidebarTabs
    .getByRole("button", { name: "Navigator", exact: true })
    .click();
  await page
    .locator(".app-panel--sidebar")
    .getByRole("button", { name: "Model space", exact: true })
    .click();
  await expect(
    page.locator(".reader-toolbar .meta-pill").first(),
  ).toContainText("scene objects");

  await sidebarTabs.getByRole("button", { name: "Views", exact: true }).click();
  await expect(page.getByRole("button", { name: "Model" })).toBeVisible();
  await expect(page.locator(".app-panel--sidebar")).toContainText(
    "metadata only",
  );

  await sidebarTabs
    .getByRole("button", { name: "Blocks", exact: true })
    .click();
  await expect(page.locator(".app-panel--sidebar")).toContainText("Blocks");
  const titleBlockEntry = page
    .locator(".app-panel--sidebar details")
    .filter({ hasText: "Title Blocks Copy of Documentline-A3" })
    .first();
  await titleBlockEntry.locator("summary").click();

  const objectCountBeforeSolo = await page
    .locator(".reader-toolbar .meta-pill")
    .first()
    .textContent();
  await titleBlockEntry.getByRole("button", { name: "Solo" }).click();
  await expect(page.locator(".filter-summary")).toContainText(
    "Block solo: Title Blocks Copy of Documentline-A3",
  );
  const objectCountAfterSolo = await page
    .locator(".reader-toolbar .meta-pill")
    .first()
    .textContent();
  expect(sceneCount(objectCountAfterSolo)).toBeLessThan(
    sceneCount(objectCountBeforeSolo),
  );

  await titleBlockEntry.getByRole("button", { name: "Hide" }).click();
  const objectCountAfterHide = await page
    .locator(".reader-toolbar .meta-pill")
    .first()
    .textContent();
  expect(sceneCount(objectCountAfterHide)).not.toBe(
    sceneCount(objectCountAfterSolo),
  );

  await titleBlockEntry.getByRole("button", { name: "Show" }).click();
  const objectCountAfterShow = await page
    .locator(".reader-toolbar .meta-pill")
    .first()
    .textContent();
  expect(sceneCount(objectCountAfterShow)).toBe(
    sceneCount(objectCountBeforeSolo),
  );

  const initialViewBox = await page.locator("svg").getAttribute("viewBox");
  await titleBlockEntry.getByRole("button", { name: "Jump" }).click();
  expect(
    await page.locator("svg .scene-hitbox--selected").count(),
  ).toBeGreaterThan(0);
  const focusedViewBox = await page.locator("svg").getAttribute("viewBox");
  expect(focusedViewBox).not.toBeNull();
  expect(focusedViewBox).not.toContain("NaN");
  expect(focusedViewBox).not.toBe(initialViewBox);
  await page
    .locator("svg .scene-hitbox--selected")
    .first()
    .dispatchEvent("click");
  await expect(
    page
      .locator(".tab-row--sidebar .tab-button--active")
      .filter({ hasText: "Navigator" }),
  ).toBeVisible();
  const activeNavigatorLink = page.locator(
    '.app-panel--sidebar [data-nav-scope="block-instance"][data-nav-handle="9E3"]',
  );
  await expect(activeNavigatorLink).toHaveClass(/tree-link--active/);
  await expect
    .poll(async () =>
      activeNavigatorLink.evaluate((element) => {
        const linkRect = element.getBoundingClientRect();
        const sidebar = element.closest(".app-panel--sidebar");
        if (!(sidebar instanceof HTMLElement)) {
          return false;
        }

        const sidebarRect = sidebar.getBoundingClientRect();
        return (
          linkRect.top >= sidebarRect.top &&
          linkRect.bottom <= sidebarRect.bottom
        );
      }),
    )
    .toBe(true);
  await page.getByRole("button", { name: "Reset view" }).click();
  await expect(page.locator("svg")).toHaveAttribute(
    "viewBox",
    baselineViewBox ?? "",
  );

  const firstHitbox = page.locator("svg [data-hitbox-for]").first();
  await firstHitbox.dispatchEvent("mouseenter", { clientX: 260, clientY: 220 });
  await firstHitbox.dispatchEvent("mousemove", { clientX: 260, clientY: 220 });
  await expect(page.locator(".reader-tooltip")).toBeVisible();
  await expect(page.locator("svg .scene-hitbox--hover")).toHaveCount(1);
  await page.waitForTimeout(300);
  await expect(page.locator(".reader-tooltip")).toBeVisible();

  await sidebarTabs
    .getByRole("button", { name: "Measure", exact: true })
    .click();
  await expect(page.locator(".app-panel--sidebar")).toContainText(
    "Display unit",
  );

  await page
    .getByLabel("Debug panel tabs")
    .getByRole("button", { name: "Diagnostics", exact: true })
    .click();
  await expect(page.locator(".app-panel--debug")).toContainText(
    "All encountered entity types were rendered.",
  );

  await page.waitForTimeout(500);
  expect(consoleErrors).toEqual([]);
});
