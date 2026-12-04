import { expect, test } from '@playwright/test';

const fixture = '/e2e/atlas-scene-fixture/';
test('particle motion advances only when reduced motion is disabled', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(fixture);
  await expect(page.getByTestId('status')).toHaveText('ready');
  const time = () =>
    page.evaluate<number>('window.atlasTest.inspect().dustTime');
  expect(await time()).toBe(0);
  await page.waitForTimeout(250);
  expect(await time()).toBe(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(time).toBeGreaterThan(0);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const hidden = await time();
  await page.waitForTimeout(250);
  expect(await time()).toBe(hidden);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(time).toBeGreaterThan(hidden);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(100);
  const paused = await time();
  await page.waitForTimeout(250);
  expect(await time()).toBe(paused);
});
test('keeps bodies within depth clipping planes as bounds expand and contract', async ({
  page,
}) => {
  await page.goto(fixture);
  await page.getByRole('button', { name: 'Small bounds' }).click();
  await page.getByRole('button', { name: 'Large bounds' }).click();
  const depths = () =>
    page.evaluate<number[]>('window.atlasTest.inspect().depths');
  await expect.poll(async () => (await depths()).length).toBe(2);
  for (const depth of await depths()) expect(Math.abs(depth)).toBeLessThan(1);
  await page.getByRole('button', { name: 'Small bounds' }).click();
  await expect.poll(async () => (await depths()).length).toBe(1);
  expect(Math.abs((await depths())[0]!)).toBeLessThan(1);
});
test('renders known geometry with WebGL, resizes and disposes', async ({
  page,
}) => {
  await page.goto(fixture);
  await expect(page.getByTestId('status')).toHaveText('ready');
  type Inspection = {
    camera: number[];
    bodies: string[];
    lines: number;
    dust: number[][];
    dustStyles: number[][];
    guideDepths: number[];
    guidePoints: {
      position: number[];
      projected: number[];
      x: number;
      y: number;
    }[];
    calls: number;
    width: number;
    height: number;
    nontransparent: number;
    error: number;
    disposals: number;
  };
  const inspect = () => page.evaluate<Inspection>('window.atlasTest.inspect()');
  const initial = await inspect();
  expect(initial.bodies).toEqual(['star', 'world', 'moon', 'station']);
  expect(initial.lines).toBe(1);
  expect(initial.dust).toHaveLength(320);
  expect(new Set(initial.dustStyles.map(([size]) => size)).size).toBe(3);
  expect(new Set(initial.dustStyles.map(([, shape]) => shape)).size).toBe(3);
  const opacities = initial.dustStyles.map((style) => style[2]!);
  const softness = initial.dustStyles.map((style) => style[3]!);
  expect(Math.min(...opacities)).toBeLessThan(0.07);
  expect(Math.max(...opacities)).toBeLessThan(0.33);
  expect(Math.max(...softness) - Math.min(...softness)).toBeGreaterThan(0.3);
  await page.evaluate('window.atlasTest.showDust(false)');
  const withoutDust = await inspect();
  expect(initial.calls - withoutDust.calls).toBe(1);
  await page.evaluate('window.atlasTest.showDust(true)');
  expect(initial.guideDepths).toHaveLength(49);
  const first = initial.guidePoints[0]!;
  const last = initial.guidePoints[48]!;
  first.position.forEach((coordinate, i) =>
    expect(last.position[i]).toBeCloseTo(coordinate),
  );
  for (const point of initial.guidePoints)
    for (const coordinate of point.projected)
      expect(Math.abs(coordinate)).toBeLessThan(1);
  // A guide segment away from the bodies must not act as a selection target.
  const guide = initial.guidePoints[12]!;
  await page.mouse.click(guide.x, guide.y);
  await expect(page.getByTestId('selection')).toHaveText('none');
  for (const depth of initial.guideDepths)
    expect(Math.abs(depth)).toBeLessThan(1);
  await expect(page.getByText('Lantern orbits Haven')).toHaveCount(0);
  expect(initial.calls).toBeGreaterThan(0);
  expect(initial.nontransparent).toBeGreaterThan(0);
  expect(initial.error).toBe(0);
  await page.evaluate('window.atlasTest.moveCamera()');
  const rotated = await inspect();
  expect(rotated.dust).not.toEqual(initial.dust);
  expect(rotated.guidePoints[12]!.projected).not.toEqual(guide.projected);
  for (const point of rotated.guidePoints)
    for (const coordinate of point.projected)
      expect(Math.abs(coordinate)).toBeLessThan(1);
  const movedDepths = await page.evaluate<number[]>(
    'window.atlasTest.inspect().depths',
  );
  expect(movedDepths.length).toBe(4);
  for (const depth of (await inspect()).guideDepths)
    expect(Math.abs(depth)).toBeLessThan(1);
  const moon = await page.evaluate<{ x: number; y: number }>(
    "window.atlasTest.screenPoint('moon')",
  );
  await page.mouse.click(moon.x, moon.y);
  await expect(page.getByTestId('selection')).toHaveText('moon');
  for (const depth of movedDepths) expect(Math.abs(depth)).toBeLessThan(1);
  await page.getByRole('button', { name: 'Resize' }).click();
  await expect
    .poll(async () => (await inspect()).width)
    .toBeGreaterThan(initial.width);
  expect((await inspect()).height).toBe(initial.height);
  expect((await inspect()).camera).toEqual([4, 5, 6]);
  await page.getByRole('button', { name: 'Change data' }).click();
  await expect
    .poll(async () => (await inspect()).bodies)
    .toEqual(['star', 'world', 'station']);
  expect((await inspect()).lines).toBe(0);
  (await inspect()).camera.forEach((coordinate, index) =>
    expect(coordinate).toBeCloseTo([4, 5, 6][index]!, 8),
  );
  expect((await inspect()).disposals).toBe(1);
  await page.getByRole('button', { name: 'Unmount' }).click();
  await expect(page.getByTestId('status')).toHaveText('disposed');
  expect((await inspect()).disposals).toBe(2);
  await expect(page.locator('canvas')).toHaveCount(0);
});

test('reports WebGL initialization failure without crashing the page', async ({
  page,
}) => {
  await page.addInitScript({
    content: `
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      if (type.startsWith('webgl')) return null;
      return original.call(this, type, ...args);
    };
  `,
  });
  await page.goto(fixture);
  await expect(page.getByTestId('status')).toHaveText('failed');
  await page.getByRole('button', { name: 'Unmount' }).click();
  await expect(page.locator('canvas')).toHaveCount(0);
});

test('reports and cleans up a graphics failure from the controls boundary', async ({
  page,
}) => {
  await page.goto(fixture);
  await expect(page.getByTestId('status')).toHaveText('ready');
  await page.evaluate('window.atlasTest.fail()');
  await expect(page.getByTestId('status')).toHaveText('failed');
  await expect(page.locator('canvas')).toHaveCount(0);
  expect(
    await page.evaluate<number>('window.atlasTest.inspect().disposals'),
  ).toBe(1);
});

test('reports real WebGL context loss and cleans up', async ({ page }) => {
  await page.goto(fixture);
  await expect(page.getByTestId('status')).toHaveText('ready');
  await page.evaluate('window.atlasTest.loseContext()');
  await expect(page.getByTestId('status')).toHaveText('failed');
  await expect(page.locator('canvas')).toHaveCount(0);
  expect(
    await page.evaluate<number>('window.atlasTest.inspect().disposals'),
  ).toBe(1);
});
