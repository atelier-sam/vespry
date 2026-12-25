import assert from 'node:assert/strict';
import test from 'node:test';
import { openFixture } from './browser.mjs';
import { channel, cleanupWorld, eventually } from './fixture.mjs';

async function setup(t) {
  const fixture = await openFixture(t, {});
  const world = cleanupWorld();
  await fixture.ctx.route(/\/api\/v\d+\/\S*\/messages/, (route) => {
    const answer = world.handle(new URL(route.request().url()), route.request().method());
    return answer ? route.fulfill(answer) : route.fallback();
  });
  return { fixture, world, page: await fixture.open() };
}

test('Ménage : rien avant le mot tapé, et le .zip entier avant la première suppression', { timeout: 90_000 }, async (t) => {
  const { fixture, world, page } = await setup(t);
  await page.getByText('Cleanup', { exact: true }).first().click();
  await page.locator('.v-crow').filter({ hasText: channel.name }).locator('.v-cbx').click();
  await page.getByRole('button', { name: 'Find my messages' }).click();
  await page.locator('.v-side-foot .v-btn-danger').click({ timeout: 45_000 });
  const go = page.locator('.v-modal-body .v-btn-danger');
  assert.equal(await go.isDisabled(), true);
  assert.equal(world.deleted.length, 0);
  await page.locator('.v-modal-confirm-input').fill('DELETE');
  await go.click();
  await eventually(() => world.deleted.length >= 1, 'première suppression', 60_000);
  const [zip] = await fixture.sw.evaluate(() => chrome.downloads.search({}));
  assert.equal(zip?.state, 'complete');
  assert.ok(Date.parse(zip.endTime) <= world.firstDeleteAt, 'zip terminé avant la première suppression');
});

test('Messages cochés : ceux d’une autre personne et les épinglés restent', { timeout: 90_000 }, async (t) => {
  const { world, page } = await setup(t);
  await page.locator('.v-crow').filter({ hasText: channel.name }).click();
  await page.locator('.v-msg').first().waitFor();
  const boxes = await page.locator('.v-msg-cbx').count();
  for (let i = boxes - 5; i < boxes; i += 1) await page.locator('.v-msg-cbx').nth(i).click();
  await page.getByRole('button', { name: /Delete selection/ }).click();
  await page.locator('.v-modal-confirm-input').fill('DELETE', { timeout: 30_000 });
  const dialog = page.locator('.v-modal');
  assert.match(await dialog.innerText(), /not yours: 1[\s\S]*pinned: 1/);
  await page.locator('.v-modal-foot .v-btn-danger').click();
  await eventually(() => world.deleted.length >= 3, 'suppression des cochés', 60_000);
  await dialog.getByText('3 of 3', { exact: true }).waitFor();
  assert.deepEqual([...world.deleted].sort((a, b) => a - b), [26, 27, 30]);
});
