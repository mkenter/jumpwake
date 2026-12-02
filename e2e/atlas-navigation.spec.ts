import { expect, test, type Page } from '@playwright/test';

const fixture = '/e2e/atlas-scene-fixture/';
type Inspection = { camera: number[]; zoom: number; target: number[] };
type Point = { x: number; y: number };
const inspect = (page: Page) =>
  page.evaluate<Inspection>('window.atlasTest.inspect()');
const point = (page: Page, id: string) =>
  page.evaluate<Point>(`window.atlasTest.screenPoint(${JSON.stringify(id)})`);
const expectClose = (actual: number[], expected: number[]) => {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!, 5));
};

test('pointer navigation, picking, focus and reset preserve the declared location', async ({
  page,
}) => {
  await page.goto(fixture);
  await expect(page.getByTestId('status')).toHaveText('ready');
  const initial = await inspect(page);
  const world = await point(page, 'world');
  await page.mouse.click(world.x, world.y);
  await expect(page.getByTestId('selection')).toHaveText('world');
  const star = await point(page, 'star');
  await page.mouse.move(star.x, star.y);
  await page.mouse.down();
  await page.mouse.move(star.x + 50, star.y + 20, { steps: 5 });
  await page.mouse.move(star.x, star.y, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByTestId('selection')).toHaveText('world');
  // A drag that returns still rotates while never picking the body.
  await page.mouse.move(star.x, star.y);
  await page.mouse.down();
  await page.mouse.move(star.x + 40, star.y + 20, { steps: 5 });
  await page.mouse.up();
  const rotated = await inspect(page);
  expect(rotated.camera).not.toEqual(initial.camera);
  await page.mouse.move(star.x, star.y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(star.x + 30, star.y + 15, { steps: 5 });
  await page.mouse.up({ button: 'right' });
  const panned = await inspect(page);
  expect(panned.target).not.toEqual(rotated.target);
  await page.mouse.wheel(0, -180);
  await expect
    .poll(async () => (await inspect(page)).zoom)
    .toBeGreaterThan(initial.zoom);
  await page.getByRole('button', { name: 'Focus world' }).click();
  const focused = await inspect(page);
  expect(focused.target).not.toEqual(panned.target);
  await page.getByRole('button', { name: 'Change data' }).click();
  await expect(page.getByTestId('status')).toHaveText('ready');
  const rebuilt = await inspect(page);
  expectClose(rebuilt.target, focused.target);
  expectClose(rebuilt.camera, focused.camera);
  await page.getByRole('button', { name: 'Reset camera' }).click();
  const reset = await inspect(page);
  expectClose(reset.target, [0, 0, 0]);
  expect(reset.zoom).toBe(1);
  await expect(page.getByTestId('selection')).toHaveText('world');
  await expect(page.getByTestId('location')).toHaveText('world');
});

test('keyboard operation works with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(fixture);
  await expect(page.getByTestId('status')).toHaveText('ready');
  const canvas = page.getByLabel('Atlas camera', { exact: false });
  const initial = await inspect(page);
  await canvas.focus();
  await page.keyboard.press('ArrowRight');
  expect((await inspect(page)).camera).not.toEqual(initial.camera);
  await page.keyboard.press('Shift+ArrowUp');
  expect((await inspect(page)).target).not.toEqual(initial.target);
  await page.keyboard.press('+');
  expect((await inspect(page)).zoom).toBeGreaterThan(initial.zoom);
  await page.keyboard.press('Home');
  const reset = await inspect(page);
  expectClose(reset.camera, initial.camera);
  expectClose(reset.target, [0, 0, 0]);
  expect(reset.zoom).toBe(1);
  await expect(page.getByTestId('location')).toHaveText('world');
});

test.describe('touch', () => {
  test.use({ hasTouch: true });
  test('tap picks, while swipe and pinch move the camera without picking', async ({
    page,
    context,
  }) => {
    await page.goto(fixture);
    await expect(page.getByTestId('status')).toHaveText('ready');
    const world = await point(page, 'world');
    await page.touchscreen.tap(world.x, world.y);
    await expect(page.getByTestId('selection')).toHaveText('world');
    const star = await point(page, 'star');
    const initial = await inspect(page);
    const cdp = await context.newCDPSession(page);
    const touch = (
      type: 'touchStart' | 'touchMove' | 'touchEnd',
      points: { x: number; y: number; id: number }[],
    ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    await touch('touchStart', [{ ...star, id: 0 }]);
    await touch('touchMove', [{ x: star.x + 45, y: star.y + 20, id: 0 }]);
    await touch('touchEnd', []);
    expect((await inspect(page)).camera).not.toEqual(initial.camera);
    await expect(page.getByTestId('selection')).toHaveText('world');
    const box = await page.locator('canvas').boundingBox();
    expect(box).not.toBeNull();
    const x = box!.x + box!.width / 2;
    const y = box!.y + box!.height / 2;
    const beforePinch = await inspect(page);
    await touch('touchStart', [
      { x: x - 30, y, id: 0 },
      { x: x + 30, y, id: 1 },
    ]);
    await touch('touchMove', [
      { x: x - 65, y, id: 0 },
      { x: x + 65, y, id: 1 },
    ]);
    await touch('touchEnd', []);
    await expect
      .poll(async () => (await inspect(page)).zoom)
      .toBeGreaterThan(beforePinch.zoom);
    await expect(page.getByTestId('selection')).toHaveText('world');
    await expect(page.getByTestId('location')).toHaveText('world');
    await cdp.detach();
  });
});

test('graphics context loss disposes the navigator and reports failure', async ({
  page,
}) => {
  await page.goto(fixture);
  await expect(page.getByTestId('status')).toHaveText('ready');
  await page.evaluate('window.atlasTest.loseContext()');
  await expect(page.getByTestId('status')).toHaveText('failed');
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByTestId('location')).toHaveText('world');
});
