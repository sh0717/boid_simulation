import assert from 'node:assert/strict';

export async function checkPortfolioControls(page) {
  const snapshot = () => page.locator('#viewport').evaluate((element) => ({ ...element.dataset }));
  const waitForTime = (time) =>
    page.waitForFunction((time) => document.getElementById('viewport').dataset.time === time, time);
  const trialSeed = page.locator('#trial-seed');
  const trialFeedback = page.locator('#trial-feedback');
  const selectedBoid = page.locator('#selected-boid');
  const inspectedId = page.locator('#inspected-id');
  const observe = page.locator('#observe-boid');
  const inspectToggle = page.locator('#inspect-toggle');
  const openDetails = ['lab-section', 'world-settings', 'obstacle-settings'];

  await page.locator('#viewport[data-ready=true]').waitFor();
  await page.waitForFunction(() => document.getElementById('viewport').dataset.paused === 'true');
  await page.locator('#restore').click();
  assert.ok(await page.locator('.viewport-hint-desktop').isVisible());
  assert.equal(await page.locator('.viewport-hint-touch').isVisible(), false);
  assert.match(await page.locator('#viewport #order').textContent(), /^\d+%$/);
  assert.equal((await trialSeed.textContent()).trim(), '22823');

  // Use a non-default scene to detect unintended resetting of other controls.
  for (const id of openDetails) await page.locator(`#${id} > summary`).click();
  await page.locator('button[data-count="160"]').click();
  await page.locator('#world-width').fill('64');
  await page.locator('#apply-world').click();
  await page.locator('#add-box').click();
  await page.locator('#cohesion').fill('0.35');
  await page.locator('#alignment').fill('0.7');
  await page.locator('#separation').fill('2.35');
  await page.locator('#perception').fill('12');
  await page.locator('#search-type').selectOption('kd-tree');
  await page.locator('#trails').uncheck();
  await page.locator('#seed').fill('42');
  await page.locator('#apply-seed').click();
  await page.waitForFunction(() => {
    const { seed, time, count, bounds, obstacles } = document.getElementById('viewport').dataset;
    return (
      seed === '42' &&
      time === '0.0000' &&
      count === '160' &&
      JSON.parse(bounds).width === 64 &&
      JSON.parse(obstacles).length === 3
    );
  });
  assert.equal((await trialSeed.textContent()).trim(), '42');

  assert.equal(await observe.getAttribute('aria-pressed'), 'false');
  await observe.click();
  assert.equal(await observe.getAttribute('aria-pressed'), 'true');
  assert.equal(await inspectToggle.getAttribute('aria-pressed'), 'true');
  assert.ok(await page.locator('#inspect').isChecked());
  assert.ok(await page.locator('#inspection-card').isVisible());
  if (await page.evaluate(() => document.fullscreenEnabled)) {
    const fullscreen = page.locator('#fullscreen');
    await fullscreen.click();
    await page.waitForFunction(() => document.fullscreenElement?.id === 'observation-stage');
    assert.ok(await page.locator(':fullscreen #inspection-card').isVisible());
    await fullscreen.click();
    await page.waitForFunction(() => !document.fullscreenElement);
  }
  const originalIndex = Number((await inspectedId.textContent()).slice(1));
  await page.locator('#inspect-next').click();
  const nextId = await inspectedId.textContent();
  assert.equal(Number(nextId.slice(1)), (originalIndex % 160) + 1);

  const initial = await snapshot();
  let priorFeedback = (await trialFeedback.textContent()).trim();
  for (const [trial, weight] of [
    ['off', 0],
    ['on', 1.2],
  ]) {
    await page.locator('#single-step').click();
    await waitForTime('0.0167');
    assert.notEqual((await snapshot()).positionHash, initial.positionHash);
    await page.locator(`[data-alignment-trial="${trial}"]`).click();
    await waitForTime('0.0000');
    const reset = await snapshot();
    for (const key of [
      'seed',
      'count',
      'bounds',
      'obstacles',
      'paused',
      'searchType',
      'positionHash',
    ])
      assert.equal(reset[key], initial[key], `trial ${trial} preserves ${key}`);
    assert.equal(Number(await page.locator('#alignment').inputValue()), weight);
    assert.equal(Number(await page.locator('#cohesion').inputValue()), 0.35);
    assert.equal(Number(await page.locator('#separation').inputValue()), 2.35);
    assert.equal(Number(await page.locator('#perception').inputValue()), 12);
    assert.equal(await page.locator('#trails').isChecked(), false);
    assert.equal(await inspectedId.textContent(), nextId);
    for (const id of openDetails)
      assert.ok(await page.locator(`#${id}`).evaluate((element) => element.open));
    const feedback = (await trialFeedback.textContent()).trim();
    assert.ok(feedback.length > 0);
    assert.notEqual(feedback, priorFeedback);
    priorFeedback = feedback;
    assert.equal((await trialSeed.textContent()).trim(), '42');
  }

  await page.getByRole('button', { name: '재생', exact: true }).click();
  await selectedBoid.fill('23');
  const beforeRefresh = Number((await snapshot()).time);
  await page.waitForFunction(
    (before) => Number(document.getElementById('viewport').dataset.time) >= before + 0.15,
    beforeRefresh,
  );
  assert.ok(await selectedBoid.evaluate((element) => document.activeElement === element));
  assert.equal(await selectedBoid.inputValue(), '23', 'live inspection preserves the input draft');
  assert.equal(await inspectedId.textContent(), nextId);
  await selectedBoid.press('Tab');
  assert.equal(await inspectedId.textContent(), '#0023');

  await page.locator('[data-alignment-trial="off"]').click();
  assert.ok(await page.getByRole('button', { name: '일시정지', exact: true }).isVisible());
  assert.equal(Number(await page.locator('#alignment').inputValue()), 0);
  assert.equal(await inspectedId.textContent(), '#0023');
  await inspectToggle.click();
  assert.equal(await observe.getAttribute('aria-pressed'), 'false');
  assert.equal(await page.locator('#inspection-card').isVisible(), false);
  console.log('PASS: same-seed alignment trials, shared inspector controls and live input draft');
}
