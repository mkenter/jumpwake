import { createGeneratedAtlas } from '../src/data/generatedAtlas';
import { expect, test } from '@playwright/test';
import { openIndex, openInspector, openChartControls } from './atlas-controls';

test('station observations and survey remain available after leaving', async ({
  page,
}) => {
  await page.goto('/e2e/atlas-shell-fixture/');
  await openIndex(page);
  const index = page.getByRole('region', { name: 'Known places' });
  const local = page.getByRole('region', { name: 'Local information' });
  await expect(local.getByText(/station sign points/)).toBeVisible();
  await expect(local.getByText('Quay station sign')).toBeVisible();
  await expect(page.getByText(/temperate world/i)).toHaveCount(0);
  await expect(page.getByText('Veil', { exact: true })).toHaveCount(0);
  await openIndex(page);
  await index.getByRole('button', { name: 'Haven' }).click();
  await page.getByRole('button', { name: 'Set as declared location' }).click();
  await openIndex(page);
  await expect(
    local.getByRole('button', { name: /survey terminal/i }),
  ).toHaveCount(0);
  await openIndex(page);
  await index.getByRole('button', { name: 'Quay' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Set as declared location' }).focus();
  await page.keyboard.press('Enter');
  await openIndex(page);
  const consult = local.getByRole('button', {
    name: 'Consult Quay survey terminal',
  });
  await consult.focus();
  await page.keyboard.press('Enter');
  await expect(
    local.getByRole('button', { name: 'Consulted Quay survey terminal' }),
  ).toBeDisabled();
  await openIndex(page);
  await index.getByRole('button', { name: 'Haven' }).click();
  const inspector = page.getByRole('region', { name: 'Haven' });
  await inspector.getByText('Reports & sources').click();
  await expect(
    inspector.locator('dd').filter({ hasText: 'Temperate' }),
  ).toBeVisible();
  await expect(
    inspector.getByText(/terminal survey describes Haven/).first(),
  ).toBeVisible();
  await expect(
    inspector.getByText(/Quay survey terminal/).first(),
  ).toBeVisible();
  await inspector
    .getByRole('button', { name: 'Set as declared location' })
    .click();
  await openIndex(page);
  await expect(
    local.getByRole('button', { name: /survey terminal/i }),
  ).toHaveCount(0);
  await openInspector(page);
  await expect(
    inspector.locator('dd').filter({ hasText: 'Temperate' }),
  ).toBeVisible();
  await expect(page.getByText('Veil', { exact: true })).toHaveCount(0);
});

test('canvas selection, index and related links share an inspector and survive context loss', async ({
  page,
}) => {
  await page.goto('/e2e/atlas-shell-fixture/');
  const canvas = page.getByLabel('Atlas camera', { exact: false });
  await expect(canvas).toBeVisible();
  const label = page
    .getByTestId('atlas-scene')
    .getByText('Haven', { exact: true });
  await expect(label).toBeVisible();
  const box = await label.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x - 22, box!.y + 9);
  await expect(page.getByRole('heading', { name: 'Haven' })).toBeFocused();
  await page
    .getByRole('region', { name: 'Haven' })
    .getByText('Reports & sources')
    .click();
  await expect(
    page.getByText('10, 0, 0', { exact: false }).first(),
  ).toContainText('approximate');
  await page
    .getByRole('region', { name: 'Haven' })
    .getByRole('button', { name: 'Lantern' })
    .click();
  await expect(page.getByRole('heading', { name: 'Lantern' })).toBeFocused();
  await expect(page.getByText('Position unknown')).toBeVisible();
  await page.evaluate(
    "document.querySelector('canvas').dispatchEvent(new Event('webglcontextlost', { cancelable: true }))",
  );
  await expect(page.getByRole('status')).toContainText('Graphics unavailable');
  await expect(page.getByRole('heading', { name: 'Lantern' })).toBeVisible();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Quay');
  await openIndex(page);
  await page.getByLabel('Search the index').fill('Drift');
  await page.getByRole('button', { name: 'Drift' }).click();
  await expect(page.getByRole('heading', { name: 'Drift' })).toBeFocused();
});

test('narrow touch and keyboard index work with reduced motion', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  await page.goto('/e2e/atlas-shell-fixture/');
  await openIndex(page);
  await page.getByRole('button', { name: 'Drift' }).tap();
  await expect(page.getByRole('heading', { name: 'Drift' })).toBeFocused();
  await expect(page.getByText('Position unknown')).toBeVisible();
  await openIndex(page);
  await page.getByLabel('Search the index').fill('Haven');
  await page.getByRole('button', { name: 'Haven' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Haven' })).toBeFocused();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Quay');
  await context.close();
});

test('the chart remains usable around dismissible overlays at desktop and mobile widths', async ({
  page,
}) => {
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/e2e/atlas-shell-fixture/');
    const canvas = page.getByLabel('Atlas camera', { exact: false });
    const box = (await canvas.boundingBox())!;
    expect(box.width).toBeGreaterThan(width * 0.95);
    expect(box.height).toBeGreaterThan(650);
    await page.getByRole('button', { name: 'Close inspector' }).click();
    await expect(canvas).toBeVisible();
    await openIndex(page);
    await expect(page.getByLabel('Search the index')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(
      page.getByRole('button', { name: 'Known places & search' }),
    ).toBeFocused();
    await expect(
      page.getByRole('region', { name: 'Known places' }),
    ).toHaveCount(0);
  }
});

test('atlas fits around the three-column breakpoint', async ({ page }) => {
  for (const width of [851, 879, 880, 881]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/e2e/atlas-shell-fixture/');
    await openIndex(page);
    await expect(page.getByLabel('Search the index')).toBeVisible();
    expect(
      await page.locator('html').evaluate((element) => element.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
});

test('legacy URLs and stored planner data leave the atlas unchanged', async ({
  page,
}) => {
  await page.goto('/e2e/atlas-shell-fixture/');
  await page.evaluate(() => {
    localStorage.setItem(
      'jumpwake.vessel',
      JSON.stringify({
        version: 2,
        ship: {
          displacementTons: 100,
          jumpRating: 2,
          jumpFuelCapacityTons: 27,
          hasFuelScoops: true,
          streamlined: true,
        },
        state: { initialFuelTons: 13 },
      }),
    );
    localStorage.setItem(
      'jumpwake.private-drive-catalog.v1',
      JSON.stringify({
        version: 1,
        edition: 'CT81',
        provenance: 'Legacy',
        rows: {},
      }),
    );
  });
  await page.addInitScript(() => {
    Object.defineProperty(crypto, 'randomUUID', {
      value: () => 'legacy-test-seed',
    });
  });
  await page.goto('/');
  await expect(
    page
      .getByTestId('atlas-scene')
      .getByText(
        createGeneratedAtlas('legacy-test-seed').system.places.find(
          (place) => place.kind === 'world',
        )!.name!,
      ),
  ).toBeVisible();
  const baseline = await page.locator('main').innerText();
  for (const url of [
    '/planner',
    '/?passage=invalid',
    '/planner?passage=invalid',
  ]) {
    await page.goto(url);
    await expect(
      page
        .getByTestId('atlas-scene')
        .getByText(
          createGeneratedAtlas('legacy-test-seed').system.places.find(
            (place) => place.kind === 'world',
          )!.name!,
        ),
    ).toBeVisible();
    expect(await page.locator('main').innerText()).toBe(baseline);
  }
});

test('declarations, inspection and camera browsing keep local context independent', async ({
  page,
}) => {
  await page.goto('/e2e/atlas-shell-fixture/');
  const declared = page.getByText('Declared location:', { exact: false });
  await openIndex(page);
  const index = page.getByRole('region', { name: 'Known places' });
  const canvas = page.getByLabel('Atlas camera', { exact: false });
  const centerOffset = async () => {
    const label = page
      .getByTestId('atlas-scene')
      .getByText('Haven', { exact: true });
    return label.evaluate((element) => ({
      x: parseFloat(element.style.left),
      y: parseFloat(element.style.top),
    }));
  };
  await openIndex(page);
  await index.getByRole('button', { name: 'Haven' }).click();
  await expect(declared).toContainText('Quay');
  await page.getByRole('button', { name: 'Set as declared location' }).click();
  await expect(declared).toContainText('Haven');
  await expect(
    page.getByText('Local context:', { exact: false }),
  ).toContainText('Haven');

  await openChartControls(page);
  await page.getByRole('button', { name: 'View wider atlas' }).click();
  const overview = await centerOffset();
  await page
    .getByRole('button', { name: 'Return to declared location' })
    .click();
  const focused = await centerOffset();
  await canvas.focus();
  await page.keyboard.press('Shift+ArrowRight');
  expect(await centerOffset()).not.toEqual(focused);
  await openIndex(page);
  await index.getByRole('button', { name: 'Lantern' }).click();
  await expect(
    page.getByText('Position unknown', { exact: true }),
  ).toBeVisible();
  await expect(declared).toContainText('Haven');
  await page
    .getByRole('button', { name: 'Return to declared location' })
    .click();
  await expect(page.getByRole('heading', { name: 'Haven' })).toBeFocused();
  const returned = await centerOffset();
  expect(returned.x).toBeCloseTo(focused.x, 2);
  expect(returned.y).toBeCloseTo(focused.y, 2);
  await openChartControls(page);
  await page.getByRole('button', { name: 'View wider atlas' }).click();
  const wider = await centerOffset();
  expect(wider.x).toBeCloseTo(overview.x, 2);
  expect(wider.y).toBeCloseTo(overview.y, 2);
  expect(wider).not.toEqual(returned);
  await expect(declared).toContainText('Haven');

  await openIndex(page);
  await index.getByRole('button', { name: 'Lantern' }).click();
  await page.getByRole('button', { name: 'Set as declared location' }).click();
  await expect(declared).toContainText('Lantern');
  await expect(
    page.getByText('Local context:', { exact: false }),
  ).toContainText('position unknown');
  await openIndex(page);
  await index.getByRole('button', { name: 'Haven' }).click();
  await page
    .getByRole('button', { name: 'Return to declared location' })
    .click();
  await expect(page.getByRole('heading', { name: 'Lantern' })).toBeFocused();

  await openIndex(page);
  await page.getByLabel('Declare an unlisted place').fill('Veil');
  await page.getByRole('button', { name: 'Declare new place' }).click();
  await expect(declared).toContainText('Veil');
  await expect(page.getByRole('heading', { name: 'Veil' })).toBeFocused();
  await expect(
    page.getByText('Position unknown', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Local context:', { exact: false }),
  ).toContainText('position unknown');
  await openIndex(page);
  await index.getByRole('button', { name: 'Haven' }).click();
  await page
    .getByRole('button', { name: 'Return to declared location' })
    .click();
  await expect(page.getByRole('heading', { name: 'Veil' })).toBeFocused();
});

test('reports and conflicting evidence can be recorded and inspected without the map', async ({
  page,
}) => {
  await page.goto('/e2e/atlas-shell-fixture/');
  await openIndex(page);
  await page.getByText('Record a report', { exact: true }).click();
  await page.getByRole('button', { name: 'Record report' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Enter the original report.',
  );
  await openIndex(page);
  await page
    .getByRole('combobox', { name: 'Subject', exact: true })
    .selectOption({ label: 'Haven' });
  await page.getByLabel('Source description').fill('Broker');
  await page
    .getByLabel('Original report')
    .fill('The broker asks 1200 credits.');
  await page.getByLabel('Date (optional)').fill('1105-032');
  await page.getByLabel('Structured assertion').selectOption('property');
  await page.getByLabel('Property', { exact: true }).fill('settlement price');
  await page.getByLabel('Value type').selectOption('number');
  await page.getByLabel('Value', { exact: true }).fill('1200');
  await page.getByRole('button', { name: 'Record report' }).click();
  await openInspector(page);
  await page.getByText('Reports & sources').click();
  let evidence = page.getByRole('region', { name: 'Reports and evidence' });
  await expect(
    evidence.getByText('The broker asks 1200 credits.'),
  ).toBeVisible();
  await expect(
    evidence.getByText('Source: Broker (secondhand) · Date: 1105-032'),
  ).toBeVisible();

  await openIndex(page);
  await page
    .getByRole('combobox', { name: 'Subject', exact: true })
    .selectOption({ label: 'Haven' });
  await page.getByLabel('Source description').fill('Pilot');
  await page.getByLabel('Source type').selectOption('firsthand');
  await page.getByLabel('Original report').fill('I saw Haven at 12, 2, 0.');
  await page.getByLabel('Structured assertion').selectOption('position');
  await page.getByLabel('Precision').selectOption('approximate');
  for (const [axis, value] of [
    ['X', '12'],
    ['Y', '2'],
    ['Z', '0'],
  ] as const)
    await page.getByLabel(axis, { exact: true }).fill(value);
  await page.getByLabel('Evidence link').selectOption('correction');
  await page.getByLabel('Link to').selectOption('position-world');
  await page.getByRole('button', { name: 'Record report' }).click();
  await openInspector(page);
  evidence = page.getByRole('region', { name: 'Reports and evidence' });
  await expect(evidence.getByText('I saw Haven at 12, 2, 0.')).toBeVisible();
  await expect(evidence.getByText('Source: Pilot (firsthand)')).toBeVisible();
  await expect(
    evidence.getByText('Corrects position: 10, 0, 0 (approximate)'),
  ).toBeVisible();
  await expect(
    evidence.getByText('Published survey', { exact: true }),
  ).toBeVisible();
  await expect(
    evidence.getByText('The broker asks 1200 credits.'),
  ).toBeVisible();

  await openIndex(page);
  await page.getByLabel('New subject name').fill('Haven');
  await page.getByLabel('Source description').fill('Survey crew');
  await page.getByLabel('Source type').selectOption('survey');
  await page
    .getByLabel('Original report')
    .fill('A different Haven is at 20, 1, 0.');
  await page.getByLabel('Structured assertion').selectOption('position');
  for (const [axis, value] of [
    ['X', '20'],
    ['Y', '1'],
    ['Z', '0'],
  ] as const)
    await page.getByLabel(axis, { exact: true }).fill(value);
  await page.getByRole('button', { name: 'Record report' }).click();
  await openInspector(page);
  await expect(page.getByRole('heading', { name: 'Haven (2)' })).toBeVisible();
  await openInspector(page);
  await page.getByText('Reports & sources').click();
  await expect(
    page
      .getByRole('region', { name: 'Reports and evidence' })
      .getByText('Source: Survey crew (survey)'),
  ).toBeVisible();
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Quay');
  await openIndex(page);
  await page
    .getByRole('region', { name: 'Known places' })
    .getByRole('button', { name: 'Haven (1)' })
    .click();
  await openInspector(page);
  await page.getByText('Reports & sources').click();
  evidence = page.getByRole('region', { name: 'Reports and evidence' });
  await expect(
    evidence.getByText('The broker asks 1200 credits.'),
  ).toBeVisible();
  await expect(evidence.getByText('I saw Haven at 12, 2, 0.')).toBeVisible();
  await expect(
    evidence.getByText('A different Haven is at 20, 1, 0.'),
  ).toHaveCount(0);
});

test('overlay composition preserves camera state, picking and independent markers', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/e2e/atlas-shell-fixture/');
  const scene = page.getByTestId('atlas-scene');
  const canvas = page.getByLabel('Atlas camera', { exact: false });
  const declared = page
    .getByText('Declared location:', { exact: false })
    .first();
  const marker = scene.getByTestId('declared-marker');
  const target = scene.getByTestId('selected-marker');
  await expect(marker).toBeVisible();
  await expect(target).toBeVisible();
  await canvas.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('+');
  const position = async () => {
    const box = (await marker.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const label = scene.getByText('Haven', { exact: true });
  const labelPosition = async () => {
    const box = (await label.boundingBox())!;
    return { x: box.x, y: box.y };
  };
  const withPanel = await position();
  const labelWithPanel = await labelPosition();
  const targetWithPanel = await target.boundingBox();
  await page.getByRole('button', { name: 'Close inspector' }).click();
  const withoutPanel = await position();
  const labelWithoutPanel = await labelPosition();
  const targetWithoutPanel = await target.boundingBox();
  const panel = await page
    .locator('#atlas-inspector')
    .evaluate((element) => element.getBoundingClientRect().width);
  // Closed panels measure zero; the shift must still be substantial and reversed on reopen.
  expect(panel).toBe(0);
  expect(withoutPanel.x - withPanel.x).toBeGreaterThan(100);
  expect(withoutPanel.y).toBeCloseTo(withPanel.y, 1);
  expect(labelWithoutPanel.x - withoutPanel.x).toBeCloseTo(
    labelWithPanel.x - withPanel.x,
    1,
  );
  expect(labelWithoutPanel.y - withoutPanel.y).toBeCloseTo(
    labelWithPanel.y - withPanel.y,
    1,
  );
  expect(targetWithoutPanel!.width).toBeCloseTo(targetWithPanel!.width, 1);
  await openInspector(page);
  const restored = await position();
  expect(restored.x).toBeCloseTo(withPanel.x, 1);
  expect(restored.y).toBeCloseTo(withPanel.y, 1);
  await expect(declared).toContainText('Quay');
  const box = (await label.boundingBox())!;
  await page.mouse.click(box.x - 22, box.y + 9);
  await expect(page.getByRole('heading', { name: 'Haven' })).toBeFocused();
  await expect(declared).toContainText('Quay');
  const selection = await target.boundingBox();
  const location = await marker.boundingBox();
  expect(
    Math.abs(selection!.x - location!.x) + Math.abs(selection!.y - location!.y),
  ).toBeGreaterThan(10);
  await openChartControls(page);
  await page.getByRole('button', { name: 'Focus selection' }).click();
  const canvasAfterFocus = (await canvas.boundingBox())!;
  const panelAfterFocus = (await page
    .locator('#atlas-inspector')
    .boundingBox())!;
  const focusedSelection = (await target.boundingBox())!;
  expect(focusedSelection.x + focusedSelection.width / 2).toBeCloseTo(
    (canvasAfterFocus.x + panelAfterFocus.x) / 2,
    0,
  );
  await openIndex(page);
  await page
    .getByRole('region', { name: 'Known places' })
    .getByRole('button', { name: 'Lantern' })
    .click();
  await expect(target).toBeHidden();
  await expect(marker).toBeVisible();
  await page
    .getByRole('button', { name: 'Return to declared location' })
    .click();
  const canvasBox = (await canvas.boundingBox())!;
  const panelBox = (await page.locator('#atlas-inspector').boundingBox())!;
  const focusedMarker = await position();
  await expect(target).toBeVisible();
  const coincident = (await target.boundingBox())!;
  expect(coincident.x + coincident.width / 2).toBeCloseTo(focusedMarker.x, 1);
  expect(focusedMarker.x).toBeCloseTo((canvasBox.x + panelBox.x) / 2, 0);
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(canvas).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  const mobilePanel = await position();
  await page.getByRole('button', { name: 'Close inspector' }).click();
  const mobileFull = await position();
  expect(mobileFull.y - mobilePanel.y).toBeGreaterThan(50);
  await openInspector(page);
  const mobileRestored = await position();
  expect(mobileRestored.y).toBeCloseTo(mobilePanel.y, 1);
  await expect(marker).toBeVisible();
});

test('both desktop panels contribute their measured footprint to chart composition', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/e2e/atlas-shell-fixture/');
  const canvas = page.getByLabel('Atlas camera', { exact: false });
  const scene = page.getByTestId('atlas-scene');
  const marker = scene.getByTestId('declared-marker');
  const label = scene.getByText('Haven', { exact: true });
  await canvas.focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('+');
  const measure = async () => {
    const m = (await marker.boundingBox())!;
    const l = (await label.boundingBox())!;
    return {
      x: m.x + m.width / 2,
      y: m.y + m.height / 2,
      relativeX: l.x - m.x,
      relativeY: l.y - m.y,
    };
  };
  const rightBox = (await page.locator('#atlas-inspector').boundingBox())!;
  const chart = (await canvas.boundingBox())!;
  const rightOnly = await measure();
  await page.getByRole('button', { name: 'Close inspector' }).click();
  const neither = await measure();
  expect(rightOnly.x - neither.x).toBeCloseTo(
    (rightBox.x - (chart.x + chart.width)) / 2,
    0,
  );
  await openIndex(page);
  const leftBox = (await page.locator('#atlas-index').boundingBox())!;
  const leftOnly = await measure();
  expect(leftOnly.x - neither.x).toBeCloseTo(
    (leftBox.x + leftBox.width - chart.x) / 2,
    0,
  );
  await openInspector(page);
  const both = await measure();
  expect(both.x - neither.x).toBeCloseTo(
    (leftBox.x +
      leftBox.width -
      chart.x +
      rightBox.x -
      (chart.x + chart.width)) /
      2,
    0,
  );
  for (const state of [rightOnly, leftOnly, both]) {
    expect(state.y).toBeCloseTo(neither.y, 1);
    expect(state.relativeX).toBeCloseTo(neither.relativeX, 1);
    expect(state.relativeY).toBeCloseTo(neither.relativeY, 1);
  }
  await page.getByRole('button', { name: 'Close known places' }).click();
  const rightAgain = await measure();
  expect(rightAgain.x).toBeCloseTo(rightOnly.x, 1);
  await expect(
    page.getByText('Declared location:', { exact: false }),
  ).toContainText('Quay');
});

test('markers stay outside bodies as zoom changes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/e2e/atlas-shell-fixture/');
  const canvas = page.getByLabel('Atlas camera', { exact: false });
  const marker = page.getByTestId('declared-marker');
  const target = page.getByTestId('selected-marker');
  const initialMarker = (await marker.boundingBox())!;
  const initialTarget = (await target.boundingBox())!;
  await canvas.focus();
  // Stay below the zoom ceiling so the same number of steps can reverse it.
  for (let i = 0; i < 8; i++) await page.keyboard.press('+');
  await expect
    .poll(async () => (await target.boundingBox())!.width)
    .toBeGreaterThan(initialTarget.width + 10);
  const zoomedMarker = (await marker.boundingBox())!;
  const zoomedTarget = (await target.boundingBox())!;
  expect(zoomedMarker.width).toBeGreaterThanOrEqual(initialMarker.width);
  expect(zoomedMarker.width).toBeLessThan(24);
  expect(zoomedMarker.y + zoomedMarker.height).toBeLessThan(zoomedTarget.y + 8);
  for (let i = 0; i < 8; i++) await page.keyboard.press('-');
  await expect
    .poll(async () => (await target.boundingBox())!.width)
    .toBeCloseTo(initialTarget.width, 0);
});
