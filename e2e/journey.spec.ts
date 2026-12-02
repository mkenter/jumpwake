import { expect, test, type Page } from '@playwright/test';
async function expectClearRouteLabels(page: Page) {
  const overlaps = await page.evaluate<string[]>(`(() => {
    const labels = [...document.querySelectorAll('[data-world-label]')].map(label => ({
      id: label.getAttribute('data-world-label'), bounds: label.getBoundingClientRect(),
    }));
    const samples = [];
    for (const path of document.querySelectorAll('[data-route-leg]')) {
      const length = path.getTotalLength();
      const matrix = path.getScreenCTM();
      const steps = Math.ceil(length / 2);
      for (let i = 0; i <= steps; i++) {
        const point = path.getPointAtLength(length * i / steps);
        samples.push(new DOMPoint(point.x, point.y).matrixTransform(matrix));
      }
    }
    for (const arrow of document.querySelectorAll('[data-route-arrow]')) {
      const matrix = arrow.getScreenCTM();
      for (let i = 1; i < arrow.points.numberOfItems; i++) {
        const start = arrow.points.getItem(i - 1);
        const end = arrow.points.getItem(i);
        for (let step = 0; step <= 4; step++) {
          samples.push(new DOMPoint(start.x + (end.x - start.x) * step / 4,
            start.y + (end.y - start.y) * step / 4).matrixTransform(matrix));
        }
      }
    }
    const padding = document.querySelector('svg[role="group"]').getScreenCTM().a * 2;
    return labels.filter(({ bounds }) => samples.some(point =>
      point.x > bounds.left - padding && point.x < bounds.right + padding &&
      point.y > bounds.top - padding && point.y < bounds.bottom + padding
    )).map(label => label.id);
  })()`);
  expect(overlaps).toEqual([]);
}

for (const [width, height] of [
  [1440, 900],
  [1280, 800],
  [1100, 800],
  [1024, 800],
  [960, 800],
  [900, 800],
  [899, 800],
  [768, 800],
  [390, 844],
] as const) {
  test(`calculated journeys and inspection at ${width}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto('/planner');
    const origin = page.getByRole('combobox', { name: 'Origin' });
    const destination = page.getByRole('combobox', { name: 'Destination' });
    const status = page.getByRole('status');
    const manifest = page.getByRole('region', { name: 'Passage manifest' });
    const inspector =
      width < 900
        ? page.getByRole('dialog')
        : page.getByRole('complementary', { name: 'World inspection' });
    const chartWorld = (name: string) =>
      page.getByRole('button', { name: new RegExp(`^Inspect ${name},`) });
    const switchView = async (view: 'Chart' | 'Manifest') => {
      if (width < 900)
        await page
          .getByRole('button', { name: new RegExp(`^${view}`) })
          .click();
    };
    const capture = async (name: string) => {
      expect(
        await page.evaluate(
          'document.documentElement.scrollWidth <= innerWidth',
        ),
      ).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(`${name}.png`),
        fullPage: true,
      });
      await page.screenshot({
        path: testInfo.outputPath(`${name}-viewport.png`),
      });
    };
    await expect(status).toHaveText('Choose an origin to begin.');
    await origin.selectOption('aster');
    await expect(status).toContainText('Choose a destination');
    await destination.selectOption('cinder');
    await expect(status).toContainText('3 jumps');
    await expect(status).toContainText('7 pc');
    await expect(status).toContainText('Cr0');
    const chart = page.getByRole('region', { name: 'Subsector chart' });
    const chartSvg = chart.locator('svg[role="group"]');
    if (width >= 900) {
      const chartBox = await chartSvg.boundingBox();
      const railBox = await page
        .getByRole('region', { name: 'Passage manifest' })
        .boundingBox();
      const mapHeading = await chart.getByRole('heading').boundingBox();
      const manifestHeading = await manifest.getByRole('heading').boundingBox();
      expect(chartBox).not.toBeNull();
      expect(railBox).not.toBeNull();
      expect(chartBox!.height).toBeGreaterThan(600);
      expect(railBox!.width).toBeGreaterThanOrEqual(280);
      expect(railBox!.width).toBeLessThanOrEqual(340);
      if (width >= 1280) expect(railBox!.width).toBeCloseTo(340, 0);
      expect(chartBox!.width).toBeGreaterThan(railBox!.width * 1.9);
      await expect(
        page.getByRole('group', { name: 'Planner view' }),
      ).toBeHidden();
      expect(Math.abs(mapHeading!.y - manifestHeading!.y)).toBeLessThan(8);
      // The SVG's view box includes the 1.1 row projection, so the rendered
      // grid should occupy the intended generous chart area.
      const gridBox = await chartSvg.locator('g').first().boundingBox();
      expect(gridBox).not.toBeNull();
      expect(gridBox!.height).toBeGreaterThan(600);
    } else {
      const chartBox = await chartSvg.boundingBox();
      expect(chartBox).not.toBeNull();
      expect(chartBox!.x).toBeGreaterThanOrEqual(0);
      expect(chartBox!.x + chartBox!.width).toBeLessThanOrEqual(width);
      expect(chartBox!.width / chartBox!.height).toBeCloseTo(650 / 800, 1);
      const hitBox = await chartWorld('Drift Lantern')
        .locator('rect')
        .boundingBox();
      expect(hitBox).not.toBeNull();
      expect(hitBox!.width).toBeGreaterThanOrEqual(44);
      expect(hitBox!.height).toBeGreaterThanOrEqual(44);
    }
    // Every inspection target, including Last Ember on the bottom row,
    // stays wholly inside the chart so its keyboard focus ring is not clipped.
    const svgBounds = (await chartSvg.boundingBox())!;
    for (const target of await chartSvg.locator('rect').all()) {
      const hit = (await target.boundingBox())!;
      expect(hit.width).toBeGreaterThanOrEqual(44);
      expect(hit.height).toBeGreaterThanOrEqual(44);
      expect(hit.x).toBeGreaterThan(svgBounds.x + 1);
      expect(hit.y).toBeGreaterThan(svgBounds.y + 1);
      expect(hit.x + hit.width).toBeLessThan(svgBounds.x + svgBounds.width - 1);
      expect(hit.y + hit.height).toBeLessThan(
        svgBounds.y + svgBounds.height - 1,
      );
    }
    for (const world of await chartSvg.locator('[data-world]').all()) {
      const label = (await world.locator('text').first().boundingBox())!;
      expect(label.height).toBeGreaterThanOrEqual(12);
      expect(label.x).toBeGreaterThanOrEqual(svgBounds.x);
      expect(label.x + label.width).toBeLessThanOrEqual(
        svgBounds.x + svgBounds.width,
      );
    }
    await expectClearRouteLabels(page);
    await capture('free-chart');
    if (width >= 900) {
      await chartWorld('Drift Lantern').hover();
      await expect(
        manifest.getByRole('button', {
          name: 'Inspect visit 2, Drift Lantern',
        }),
      ).toHaveAttribute('data-highlighted', 'true');
    }
    await chartWorld('Drift Lantern').focus();
    await page.keyboard.press('Enter');
    await expect(inspector).toContainText('Gas giant · free scooping');
    await expect(inspector.getByRole('heading')).toBeFocused();
    await expect(destination).toHaveValue('cinder');
    await capture('inspection');
    await page.keyboard.press('Escape');
    await expect(chartWorld('Drift Lantern')).toBeFocused();
    await switchView('Manifest');
    await expect(manifest.getByRole('listitem')).toHaveCount(4);
    await expect(manifest).toContainText('Scoop 40 t unrefined fuel');
    await destination.selectOption('orison');
    await expect(status).toContainText('7 jumps');
    await expect(status).toContainText('15 pc');
    await expect(status).toContainText('Cr4,000');
    await expect(manifest.getByRole('listitem')).toHaveCount(8);
    const firstPurchase = manifest.getByRole('button', {
      name: 'Inspect visit 5, Serein',
    });
    const secondPurchase = manifest.getByRole('button', {
      name: 'Inspect visit 7, Serein',
    });
    await expect(firstPurchase).toContainText('0 → 20 t');
    await expect(secondPurchase).toContainText('40 → 60 t');
    await expect(secondPurchase).toContainText('Cr2,000');
    await secondPurchase.click();
    await expect(inspector).toContainText('Visits 5, 7 on your passage');
    await capture('selected-serein-inspection');
    if (width < 900) {
      await inspector
        .getByRole('button', { name: 'Add required waypoint' })
        .focus();
      await page.keyboard.press('Tab');
      await expect(
        inspector.getByRole('button', { name: 'Close world details' }),
      ).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(
        inspector.getByRole('button', { name: 'Add required waypoint' }),
      ).toBeFocused();
    }
    await inspector
      .getByRole('button', { name: 'Close world details' })
      .click();
    await expect(secondPurchase).toBeFocused();
    await expect(manifest).toBeVisible();
    await capture('paid-return-manifest');
    // Every event has distinct accessible-description targets, including repeat visits.
    const ids = await page
      .locator('[id]')
      .evaluateAll((nodes) => nodes.map((node) => node.id));
    expect(new Set(ids).size).toBe(ids.length);
    await switchView('Chart');
    const legs = page.locator('path[data-route-leg]');
    await expect(legs).toHaveCount(7);
    const plottedWorlds = [
      'Aster Quay',
      'Drift Lantern',
      'Echo Basin',
      'Kestrel Vault',
      'Serein',
      'Ilex',
      'Serein',
      'Orison',
    ];
    const plottedPoints: number[][][] = [];
    for (let index = 0; index < 7; index++) {
      const line = legs.nth(index);
      const path = (await line.getAttribute('d'))!;
      expect(path).toContain(' C ');
      const coordinates = path
        .replace(/[MC]/g, '')
        .trim()
        .split(/\s+/)
        .map(Number);
      const points = Array.from({ length: 4 }, (_, pointIndex) =>
        coordinates.slice(pointIndex * 2, pointIndex * 2 + 2),
      );
      plottedPoints.push(points);
      const head = (await chart
        .locator('[data-route-arrow]')
        .nth(index)
        .getAttribute('points'))!
        .trim()
        .split(/\s+/)
        .map((pair) => pair.split(',').map(Number));
      expect(points.at(-1)).toEqual(head[1]);
      expect(points).toHaveLength(4);
      for (const [name, endpoint, arriving] of [
        [plottedWorlds[index], points[0], false],
        [plottedWorlds[index + 1], points.at(-1), true],
      ] as const) {
        const center = await page
          .getByRole('button', { name: new RegExp(`^Inspect ${name},`) })
          .locator('circle')
          .nth(1)
          .evaluate((element) => ({
            x: Number(element.getAttribute('cx')),
            y: Number(element.getAttribute('cy')),
            radius: Number(element.getAttribute('r')),
          }));
        if (arriving) {
          expect(
            Math.hypot(endpoint![0]! - center.x, endpoint![1]! - center.y),
          ).toBeCloseTo(center.radius + 1);
        } else {
          expect(endpoint![0]).toBeCloseTo(center.x, 5);
          expect(endpoint![1]).toBeCloseTo(center.y, 5);
        }
      }
    }
    const middle = (points: number[][]) => [
      (points[0]![0]! +
        3 * points[1]![0]! +
        3 * points[2]![0]! +
        points[3]![0]!) /
        8,
      (points[0]![1]! +
        3 * points[1]![1]! +
        3 * points[2]![1]! +
        points[3]![1]!) /
        8,
    ];
    const outward = middle(plottedPoints[4]!);
    const returning = middle(plottedPoints[5]!);
    // Compare across the shared sweep, not along it: the visible curves are
    // trimmed at opposite markers, so their halfway parameters are staggered.
    const edgeX = plottedPoints[5]![0]![0]! - plottedPoints[4]![0]![0]!;
    const edgeY = plottedPoints[5]![0]![1]! - plottedPoints[4]![0]![1]!;
    const separation = Math.abs(
      (-(outward[0]! - returning[0]!) * edgeY +
        (outward[1]! - returning[1]!) * edgeX) /
        Math.hypot(edgeX, edgeY),
    );
    expect(separation).toBeGreaterThan(5);
    expect(separation).toBeLessThan(10);
    await expect(legs.nth(4)).toHaveAttribute('data-traversals', '2');
    await expect(legs.nth(5)).toHaveAttribute('data-traversals', '2');
    await expect(chart.locator('[data-route-arrow]')).toHaveCount(7);
    expect(
      await page.evaluate(
        'getComputedStyle(document.querySelector("[data-route-arrow]")).fill',
      ),
    ).toBe('none');
    expect(
      await page.evaluate(
        'parseFloat(getComputedStyle(document.querySelector("path[data-route-leg]")).strokeWidth)',
      ),
    ).toBeLessThan(2);
    await page
      .getByRole('navigation', { name: 'Planner navigation' })
      .getByRole('button', { name: 'Chart', exact: true })
      .click();
    await expectClearRouteLabels(page);
    const labelPositions = await chart
      .locator('[data-world-label]')
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('transform')),
      );
    await chartWorld('Serein').hover();
    expect(
      await chart
        .locator('[data-world-label]')
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute('transform')),
        ),
    ).toEqual(labelPositions);
    await chart.getByRole('heading').hover();
    await capture('paid-return-chart');
    await chartWorld('Last Ember').focus();
    await page.keyboard.press('Space');
    await expect(inspector).toContainText('No local fuel');
    await inspector.getByRole('button', { name: 'Set destination' }).click();
    await expect(chartWorld('Last Ember')).toBeFocused();
    await expect(status).toContainText('Destination unreachable');
    await switchView('Manifest');
    await expect(manifest.getByRole('listitem')).toHaveCount(0);
    await destination.selectOption('aster');
    await expect(status).toContainText('0 jumps');
    await expect(manifest).toContainText('Already at your destination');
    await expect(manifest).toContainText('Arrival: 60 t');
    await destination.selectOption('');
    await expect(status).toContainText('Choose a destination');
    expect(errors).toEqual([]);
  });
}
test('touch inspection, endpoint actions and responsive state retention', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto('/planner');
  await page.getByRole('button', { name: 'Plan a journey', exact: true }).tap();
  const world = page.getByRole('button', {
    name: 'Inspect Drift Lantern, 0202',
  });
  const bounds = await world.locator('rect').boundingBox();
  expect(bounds!.width).toBeGreaterThanOrEqual(44);
  await world.tap();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Set origin', exact: true }).tap();
  await expect(page.getByRole('combobox', { name: 'Origin' })).toHaveValue(
    'drift',
  );
  await page.getByRole('button', { name: /^Manifest/ }).tap();
  await page.setViewportSize({ width: 899, height: 800 });
  await expect(page.getByRole('button', { name: /^Manifest/ })).toBeVisible();
  await expect(page.locator('#passage-chart')).toBeHidden();
  await expect(page.locator('#passage-manifest')).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(
    page.getByRole('region', { name: 'Subsector chart' }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Passage manifest' }),
  ).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Destination' })).toHaveValue(
    'cinder',
  );
  const returnEvent = page.getByRole('button', {
    name: 'Inspect visit 1, Drift Lantern',
  });
  await returnEvent.click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(returnEvent).toBeFocused();
  await expect(
    page.getByRole('region', { name: 'Passage manifest' }),
  ).toBeVisible();
  await context.close();
});

test('repairs an infeasible specified itinerary', async ({ page }) => {
  await page.goto('/planner');
  await page.getByRole('combobox', { name: 'Origin' }).selectOption('aster');
  await page
    .getByRole('combobox', { name: 'Destination' })
    .selectOption('cinder');
  await page.getByText('Advanced routing').click();
  await page
    .getByRole('combobox', { name: 'Routing mode' })
    .selectOption('direct');
  await expect(page.getByRole('status')).toContainText('Leg 1');
  await page.getByRole('button', { name: 'Add stop' }).click();
  await expect(page.getByRole('status')).toContainText(
    'Leg 1: Aster Quay to Aster Quay',
  );
  await page.getByRole('combobox', { name: 'Stop 1' }).selectOption('brass');
  await expect(page.getByRole('status')).toContainText('2 jumps');
  await page.getByRole('button', { name: 'Remove stop 1' }).click();
  await expect(page.getByRole('status')).toContainText('Leg 1');
});

for (const width of [390, 1440]) {
  test(`chart selections preserve the viewport at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/planner');
    const chart = page.locator('#passage-chart');
    const choose = async (name: string, action: string) => {
      const world = chart.getByRole('button', {
        name: new RegExp(`Inspect ${name},`),
      });
      await world.scrollIntoViewIfNeeded();
      await world.focus();
      await page.keyboard.press('Enter');
      const button = page.getByRole('button', { name: action, exact: true });
      await button.scrollIntoViewIfNeeded();
      const before = await world.evaluate(
        (element) => element.getBoundingClientRect().top,
      );
      await button.click();
      await expect(world).toBeFocused();
      await expect
        .poll(async () =>
          Math.abs(
            (await world.evaluate(
              (element) => element.getBoundingClientRect().top,
            )) - before,
          ),
        )
        .toBeLessThan(3);
      await expect(chart).toBeVisible();
    };
    await choose('Aster Quay', 'Set origin');
    await choose('Cinder Rest', 'Set destination');
    await choose('Brass Ledger', 'Add required waypoint');
    await expect(page.getByRole('combobox', { name: 'Stop 1' })).toHaveValue(
      'brass',
    );
    await page.getByRole('button', { name: 'Add stop', exact: true }).click();
    await page.getByRole('combobox', { name: 'Stop 2' }).selectOption('drift');
    await page.getByRole('button', { name: 'Move stop 2 earlier' }).click();
    await expect(page.getByRole('combobox', { name: 'Stop 1' })).toHaveValue(
      'drift',
    );
    await page.getByRole('button', { name: 'Remove stop 1' }).click();
    await expect(page.getByRole('combobox', { name: 'Stop 1' })).toHaveValue(
      'brass',
    );
  });
}

test('desktop inspection remains visible and manifest selections restore focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  await page.goto('/planner');
  await page.getByRole('combobox', { name: 'Origin' }).selectOption('aster');
  await page
    .getByRole('combobox', { name: 'Destination' })
    .selectOption('cinder');
  const world = page.getByRole('button', { name: /^Inspect Last Ember,/ });
  await world.scrollIntoViewIfNeeded();
  await world.click();
  const inspector = page.getByRole('complementary', {
    name: 'World inspection',
  });
  const heading = inspector.getByRole('heading', { level: 2 });
  await expect(heading).toBeFocused();
  const bounds = await heading.evaluate((element) =>
    element.getBoundingClientRect().toJSON(),
  );
  expect(bounds.top).toBeGreaterThanOrEqual(0);
  expect(bounds.bottom).toBeLessThanOrEqual(700);
  await inspector.getByRole('button', { name: 'Close world details' }).click();
  const event = page.getByRole('button', { name: /^Inspect visit 2,/ });
  await event.click();
  await inspector
    .getByRole('button', { name: 'Set origin', exact: true })
    .click();
  await expect(page.getByRole('combobox', { name: 'Origin' })).toBeFocused();
});

test('switching desktop worlds resets inspector scroll without moving the page', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 400 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/planner');
  await page.getByText('Chart bureau ·').click();
  const remark = 'Long observation '.repeat(40);
  await page.getByLabel('Load navigation chart').setInputFiles({
    name: 'long.tab',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      `Hex\tName\tUWP\tPBG\tRemarks\n0101\tFirst\tA000000-0\t001\t${remark}\n0102\tSecond\tA000000-0\t001\t${remark}\n`,
    ),
  });
  const first = page.locator('[data-world="hex-0101"]');
  const second = page.locator('[data-world="hex-0102"]');
  await first.scrollIntoViewIfNeeded();
  await first.click();
  const inspector = page.getByRole('complementary', {
    name: 'World inspection',
  });
  const scrolled = await inspector.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    return element.scrollTop;
  });
  expect(scrolled).toBeGreaterThan(0);
  await second.scrollIntoViewIfNeeded();
  const pageY = await page.evaluate<number>('window.scrollY');
  await second.click();
  const heading = inspector.getByRole('heading', { level: 2 });
  await expect(heading).toContainText('Second');
  await expect(heading).toBeFocused();
  expect(await inspector.evaluate((element) => element.scrollTop)).toBe(0);
  expect(await page.evaluate<number>('window.scrollY')).toBe(pageY);
  const bounds = (await heading.boundingBox())!;
  const inspectorBounds = (await inspector.boundingBox())!;
  expect(bounds.y).toBeGreaterThanOrEqual(inspectorBounds.y);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(
    inspectorBounds.y + inspectorBounds.height,
  );
});

for (const width of [1024, 1440]) {
  test(`desktop inspector remains clickable beneath condensed navigation at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/planner');
    const world = page.getByRole('button', { name: /^Inspect Last Ember,/ });
    await world.scrollIntoViewIfNeeded();
    const nav = page.getByRole('navigation', { name: 'Planner navigation' });
    await expect(nav).toHaveAttribute('data-condensed', 'true');
    await world.click();
    const inspector = page.getByRole('complementary', {
      name: 'World inspection',
    });
    const close = inspector.getByRole('button', {
      name: 'Close world details',
    });
    const navBounds = (await nav.boundingBox())!;
    const closeBounds = (await close.boundingBox())!;
    expect(closeBounds.y).toBeGreaterThanOrEqual(
      navBounds.y + navBounds.height,
    );
    await close.click();
    await expect(inspector).toBeHidden();
    await expect(world).toBeFocused();
  });
}

test('swaps endpoints using the keyboard', async ({ page }) => {
  await page.goto('/planner');
  const origin = page.getByRole('combobox', { name: 'Origin' });
  const destination = page.getByRole('combobox', { name: 'Destination' });
  const swap = page.getByRole('button', { name: 'Swap endpoints' });
  await expect(swap).toBeDisabled();
  await origin.selectOption('aster');
  await destination.selectOption('cinder');
  await swap.focus();
  await page.keyboard.press('Enter');
  await expect(origin).toHaveValue('cinder');
  await expect(destination).toHaveValue('aster');
  await expect(page.getByRole('status')).not.toContainText('Choose');
});
