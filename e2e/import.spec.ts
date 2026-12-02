import { expect, test } from '@playwright/test';
test.use({ hasTouch: true });
const header =
  '# Original synthetic test chart\nHex\tName\tUWP\tPBG\tRemarks\n';
const record = (hex: string, name: string, port = 'X', pbg = '001') =>
  `${hex}\t${name}\t${port}000000-0\t${pbg}\tTest supplied remark\n`;
for (const width of [1440, 1024, 390]) {
  test(`local chart workflow and density at ${width}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/planner');
    await page.getByText('Chart bureau ·').click();
    const input = page.getByLabel('Load navigation chart');
    for (const count of [3, 24, 80]) {
      const content =
        header +
        Array.from({ length: count }, (_, i) =>
          record(
            `${String(Math.floor(i / 10) + 1).padStart(2, '0')}${String((i % 10) + 1).padStart(2, '0')}`,
            `World ${i + 1} Full Name`,
          ),
        ).join('') +
        record('3240', 'Far world');
      await input.setInputFiles({
        name: 'custom.tab',
        mimeType: 'text/plain',
        buffer: Buffer.from(content),
      });
      await expect(
        page.getByRole('combobox', { name: 'Origin', exact: true }),
      ).toHaveValue('');
      await page
        .getByRole('combobox', { name: 'Origin', exact: true })
        .selectOption('hex-0101');
      await page
        .getByRole('combobox', { name: 'Destination', exact: true })
        .selectOption('hex-0103');
      await expect(page.getByRole('status').first()).toContainText('1 jump');
      await page.getByRole('button', { name: 'Chart', exact: true }).click();
      const world = page.locator('[data-world="hex-0102"]');
      await world.focus();
      await expect(world).toBeFocused();
      await page.keyboard.press(count === 24 ? 'Space' : 'Enter');
      await expect(
        page.getByRole('heading', { name: /World 2 Full Name/ }),
      ).toBeVisible();
      await page.getByText('Raw chart metadata').click();
      await expect(page.getByText('Test supplied remark')).toBeVisible();
      await page.getByRole('button', { name: 'Close world details' }).click();
      await page
        .locator('#passage-chart')
        .screenshot({ path: info.outputPath(`${width}-${count}-chart.png`) });
      expect(
        await page.evaluate(
          'document.documentElement.scrollWidth <= innerWidth',
        ),
      ).toBe(true);
    }
    await page
      .getByRole('combobox', { name: 'Imported subsector' })
      .selectOption('P');
    await expect(
      page.getByRole('combobox', { name: 'Origin', exact: true }),
    ).toHaveValue('');
    await page
      .getByRole('combobox', { name: 'Origin', exact: true })
      .selectOption('hex-3240');
    await page
      .getByRole('combobox', { name: 'Destination', exact: true })
      .selectOption('hex-3240');
    await page.getByRole('button', { name: 'Manifest', exact: true }).click();
    await expect(
      page.getByText('Already at your destination. No travel needed.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Return to Ember Reach' }).click();
    await expect(
      page.getByRole('combobox', { name: 'Origin', exact: true }),
    ).toHaveValue('');
    await expect(
      page
        .getByRole('combobox', { name: 'Origin', exact: true })
        .locator('option'),
    ).toHaveCount(16);
    await input.setInputFiles({
      name: 'bad.tab',
      mimeType: 'text/plain',
      buffer: Buffer.from(header + 'bad'),
    });
    await expect(page.getByRole('alert')).toContainText('Line 3');
    expect(errors).toEqual([]);
  });
}

test('imported ship eligibility, comparison, manifest, unreachable and touch inspection', async ({
  page,
}) => {
  await page.goto('/planner');
  await page.getByText('Chart bureau ·').click();
  const data =
    header +
    record('0101', 'Departure', 'A', '000') +
    record('0104', 'Paid port', 'C', '000') +
    record('0107', 'Arrival', 'E', '000') +
    record('0202', 'Scoop one') +
    record('0205', 'Scoop two') +
    record('0810', 'Isolated', 'X', '000');
  await page.getByLabel('Load navigation chart').setInputFiles({
    name: 'routes.tab',
    mimeType: 'text/plain',
    buffer: Buffer.from(data),
  });
  await page
    .getByRole('combobox', { name: 'Origin', exact: true })
    .selectOption('hex-0101');
  await page
    .getByRole('combobox', { name: 'Destination', exact: true })
    .selectOption('hex-0107');
  await expect(page.getByRole('status').first()).toContainText('Cr0');
  await page.getByRole('radio', { name: /Fewest jumps/ }).check();
  await expect(page.getByRole('status').first()).toContainText('Cr6,000');
  await expect(
    page.getByText('Buy 60 t unrefined fuel from starport at Cr100/t'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Edit particulars' }).click();
  await page.getByLabel('Fuel scoops fitted').uncheck();
  await page.getByRole('button', { name: 'Apply particulars' }).click();
  await expect(page.getByRole('status').first()).toContainText('Cr6,000');
  await page.locator('[data-world="hex-0202"] rect').click();
  await expect(page.getByText('No local fuel')).toBeVisible();
  await page.getByRole('button', { name: 'Close world details' }).click();
  await page
    .getByRole('combobox', { name: 'Destination', exact: true })
    .selectOption('hex-0810');
  await expect(
    page.getByRole('heading', { name: 'Destination unreachable.' }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Chart', exact: true }).click();
  // The group bounds include offset, noninteractive labels; tap the world hit area.
  await page.locator('[data-world="hex-0202"] rect').tap();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Set destination' }).click();
  await expect(
    page.getByRole('combobox', { name: 'Destination', exact: true }),
  ).toHaveValue('hex-0202');
});

test('restores the selected imported subsector after reload and can forget it', async ({
  page,
}) => {
  await page.goto('/planner');
  await page.getByText('Chart bureau ·').click();
  await page.getByLabel('Load navigation chart').setInputFiles({
    name: 'sector.tab',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      header + record('0101', 'First') + record('0901', 'Second'),
    ),
  });
  await page.getByLabel('Imported subsector').selectOption('B');
  await page.reload();
  await expect(
    page.getByRole('heading', { name: /sector.tab · Subsector B/ }),
  ).toBeVisible();
  await expect(
    page.getByRole('combobox', { name: 'Origin' }).locator('option'),
  ).toContainText(['Choose origin', 'Second']);
  await page.getByText('Chart bureau ·').click();
  await expect(page.getByLabel('Imported subsector')).toHaveValue('B');
  await expect(
    page.getByText('Source: sector.tab', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Forget imported chart' }).click();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: /Ember Reach.*field chart/ }),
  ).toBeVisible();
});

test('imports a dropped chart and preserves it when a drop is invalid', async ({
  page,
}) => {
  await page.goto('/planner');
  await page.getByText('Chart bureau', { exact: false }).first().click();
  const dropZone = page
    .getByText('Drop a T5 Tab Delimited chart here, or choose a file.')
    .locator('..');
  const drop = async (files: { name: string; content: string }[]) => {
    const data = await page.evaluateHandle(`(() => {
      const transfer = new DataTransfer();
      for (const entry of ${JSON.stringify(files)}) {
        transfer.items.add(new File([entry.content], entry.name));
      }
      return transfer;
    })()`);
    await dropZone.dispatchEvent('drop', { dataTransfer: data });
    await data.dispose();
  };
  await drop([
    {
      name: 'dropped.tab',
      content: `${header}0101\tDropped World\tA867A99-C\t100\t\n`,
    },
  ]);
  await expect(
    page.getByText('Source: dropped.tab.', { exact: false }),
  ).toBeVisible();
  await drop([{ name: 'bad.tab', content: 'invalid' }]);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(
    page.getByText('Source: dropped.tab.', { exact: false }),
  ).toBeVisible();
  await drop([
    { name: 'a.tab', content: '' },
    { name: 'b.tab', content: '' },
  ]);
  await expect(page.getByText('Drop one chart file at a time.')).toBeVisible();
});

test('inspection distinguishes unknown fuel and advisory zones', async ({
  page,
}) => {
  await page.goto('/planner');
  await page.getByText('Chart bureau ·').click();
  await page.getByLabel('Load navigation chart').setInputFiles({
    name: 'unknown.tab',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Hex\tName\tUWP\tPBG\tZone\n0101\tMystery\t?0?0???-?\t?0?\tR\n0102\tPort\tA000000-0\t000\t\n',
    ),
  });
  await page.getByRole('button', { name: 'Chart', exact: true }).click();
  await page.locator('[data-world="hex-0101"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Main world size: Belt')).toBeVisible();
  await expect(page.getByText('Travel zone: red (advisory)')).toBeVisible();
  await expect(
    page.getByText(/Some fuel availability is unknown/),
  ).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Chart', exact: true }).click();
  await page.locator('[data-world="hex-0101"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Main world size: Belt')).toBeVisible();
});

for (const width of [1200, 390]) {
  test(`imported profile and actions at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/planner');
    await page.getByText('Chart bureau ·').click();
    await page.getByLabel('Load navigation chart').setInputFiles({
      name: 'profile.tab',
      mimeType: 'text/plain',
      buffer: Buffer.from(
        'Hex\tName\tUWP\tPBG\tRemarks\n0101\tProfile\tA867A99-C\t503\tSynthetic\n',
      ),
    });
    await page.getByRole('button', { name: 'Chart', exact: true }).click();
    await page.locator('[data-world="hex-0101"]').focus();
    await page.keyboard.press('Enter');
    const inspector =
      width < 600
        ? page.getByRole('dialog')
        : page.getByRole('complementary', { name: 'World inspection' });
    await expect(inspector).toContainText('Tech levelC · 12');
    await expect(inspector).toContainText(
      'Population multiplier5 · 5 × population base',
    );
    await expect(inspector).toContainText('Gas giants3 · 3');
    await inspector.getByText('Raw chart metadata').click();
    await expect(inspector.getByText('Synthetic')).toBeVisible();
    await expect(
      inspector.getByRole('button', { name: 'Set destination' }),
    ).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(inspector).not.toBeVisible();
    await expect(page.locator('[data-world="hex-0101"]')).toBeFocused();
  });
}
