// Real static Web and /mobile/ builds against the disposable HTTPS backend.
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const { chromium } = require('../frontend/node_modules/playwright');
const { expect } = require('../frontend/node_modules/playwright/test');
const origin = process.argv[2];
assert.equal(new URL(origin).hostname, '127.0.0.1', 'Only the local disposable proxy is allowed');
const output = path.resolve(__dirname, '../output/production-proxy');
async function verifyCalendar(browser, errors, checks) {
  const token = process.env.SHUYANG_TEST_ADMIN_TOKEN;
  if (!token) return;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, ignoreHTTPSErrors: true });
  try {
    await context.addInitScript(value => {
      sessionStorage.setItem('shuyang_home_session', value);
      localStorage.setItem('shuyang_home_token', value);
    }, token);
    async function fixture(route, method, body) {
      const response = await context.request.fetch(origin + '/api' + route, {
        method, headers: { Authorization: 'Bearer ' + token }, data: body
      });
      assert.equal(response.status(), 200, route);
      return (await response.json()).data;
    }
    for (const platform of ['web', 'h5']) {
      const title = '日历导出验收' + '沭阳老乡相聚'.repeat(6) + '🎉';
      const event = await fixture('/events', 'POST', {
        title, category: '乡情聚会', location: '隔离验收场地东门集合', description: '自动化验收使用的合成活动安排。',
        startsAt: new Date(Date.now() + 86400000).toISOString(), endsAt: new Date(Date.now() + 90000000).toISOString(),
        capacity: 10, status: 'published'
      });
      const trip = await fixture('/life/entries', 'POST', {
        requestId: require('node:crypto').randomUUID(),
        type: 'trip', title: '日历验收出行卡-' + platform, region: '江苏沭阳', category: '活动出行', content: '本条出行安排仅用于隔离浏览器测试。',
        referenceId: event.id, meeting: '东门集合', transport: '乘坐公交到达东门', contact: '隔离测试组织者', meetingPointsText: '东门'
      });
      const page = await context.newPage();page.setDefaultTimeout(15000);
      page.on('pageerror', error => errors.push(platform + ' calendar: ' + error.message));
      await page.goto(origin + (platform === 'web' ? '/#life' : '/mobile/#/pages/index/index?section=life'));
      const life = page.locator('.life-hub');
      await life.locator('.life-categories').getByRole('button', { name: /活动出行/ }).click();
      await life.locator('.life-list-item').filter({ hasText: trip.title }).click();
      const downloadPromise = page.waitForEvent('download');
      await life.getByRole('button', { name: '保存到日历', exact: true }).click();
      const download = await downloadPromise;
      assert.equal(await download.failure(), null);
      const file = fs.readFileSync(await download.path(), 'utf8');
      assert(file.split('\r\n').every(line => Buffer.byteLength(line, 'utf8') <= 75));
      assert(file.replace(/\r\n /g, '').includes('SUMMARY:' + title + '\r\n'));
      assert(file.includes('DTSTART:' + event.startsAt.replace(/[-:]/g, '').replace(/\.\d+/, '')));
      checks.push(platform + ': downloaded calendar preserves long Chinese titles and complete UTF-8 characters');
      await fixture('/events/' + event.id, 'PUT', { ...event, status: 'cancelled' });
      await page.reload();
      await life.locator('.life-categories').getByRole('button', { name: /活动出行/ }).click();
      await life.getByRole('button', { name: '我的发布', exact: true }).click();
      await life.locator('.life-list-item').filter({ hasText: trip.title }).click();
      const calendarButton = life.getByRole('button', { name: '保存到日历', exact: true });
      if (platform === 'h5') await expect(calendarButton).toHaveAttribute('disabled', 'true');
      else await expect(calendarButton).toBeDisabled();
      await expect(life.getByText('活动已取消或撤下，请以活动详情最新安排为准。', { exact: true })).toBeVisible();
      await page.screenshot({ path: path.join(output, platform + '-calendar-cancelled.png'), fullPage: true });
      checks.push(platform + ': cancelled activity explains its state and disables calendar export');
      await page.close();
    }
  } finally { await context.close(); }
}
async function verifyWorkCenter(browser, errors, checks) {
  const token = process.env.SHUYANG_TEST_ADMIN_TOKEN;
  if (!token) return;
  for (const platform of ['web', 'h5']) {
    const web = platform === 'web';
    const context = await browser.newContext({
      viewport: web ? { width: 1280, height: 900 } : { width: 390, height: 844 },
      ignoreHTTPSErrors: true
    });
    try {
      await context.addInitScript(value => {
        sessionStorage.setItem('shuyang_home_session', value);
        localStorage.setItem('shuyang_home_token', value);
      }, token);
      async function fixture(route, method = 'GET', body) {
        const response = await context.request.fetch(origin + '/api' + route, {
          method, headers: { Authorization: 'Bearer ' + token }, data: body
        });
        assert.equal(response.status(), 200, route);
        return (await response.json()).data;
      }
      const inbox = () => fixture('/work/notices?unread=true');
      const initial = await inbox();
      if (initial.total) await fixture('/work/notices/read-through', 'POST', { through: initial.through });
      const events = [];
      for (const label of ['乡友会面', '活动交流', '新会员见面']) {
        const event = await fixture('/events', 'POST', {
          title: platform + '工作中心验收·' + label, category: '乡情聚会', location: '隔离验收场地',
          description: '仅用于浏览器通知验收的合成活动。', startsAt: new Date(Date.now() + 86400000).toISOString(),
          endsAt: new Date(Date.now() + 90000000).toISOString(), capacity: 10, status: 'published'
        });
        events.push(event);
        await fixture('/events/' + event.id + '/signup', 'POST');
      }
      const notices = (await inbox()).items;
      assert.equal(notices.length, 3);
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on('pageerror', error => errors.push(platform + ' work: ' + error.message));
      await page.goto(origin + (web ? '/#notifications' : '/mobile/'));
      if (!web) {
        await page.locator('.bottom-nav').getByText('消息', { exact: false }).click();
        await page.locator('.work-message-tabs').getByText(/业务通知/).click();
      }
      const hub = page.locator(web ? '.work-hub' : '.work-mobile');
      const count = number => hub.getByText('共 ' + number + ' 条', { exact: true });
      const badge = page.locator(web ? '.chips[aria-label="消息分类"]' : '.work-message-tabs').getByText(/业务通知/);
      await hub.getByText('未读通知', { exact: true }).click();
      await expect(count(3)).toBeVisible();
      await expect(badge).toHaveText(/业务通知\s*3/);

      const readUrl = origin + '/api/work/notices/' + notices[0].id + '/read';
      let releaseRead;
      const waitForReturn = new Promise(resolve => { releaseRead = resolve; });
      await page.route(readUrl, async route => {
        const response = await route.fetch();
        await waitForReturn;
        await route.fulfill({ response });
      }, { times: 1 });
      try {
        const readRequest = page.waitForRequest(readUrl);
        await hub.getByText('查看详情', { exact: true }).first().click();
        await readRequest;
        await expect(hub.locator('.work-detail')).toContainText(events[2].title);
        await hub.getByText('返回列表', { exact: true }).click();
      } finally { releaseRead(); }
      await expect(count(2)).toBeVisible();
      await expect(badge).toHaveText(/业务通知\s*2/);
      await expect(hub.locator('.work-detail')).toHaveCount(0);
      checks.push(platform + ': unread list and badge update after leaving a detail with a pending read response');

      await hub.getByText('标为已读', { exact: true }).first().click();
      await expect(count(1)).toBeVisible();
      await expect(badge).toHaveText(/业务通知\s*1/);
      const beforeBatch = await inbox();
      assert.deepEqual(beforeBatch.items.map(row => row.id), [notices[2].id]);
      checks.push(platform + ': individual read persists and removes exactly the selected notice');

      await fixture('/events/' + events[0].id + '/cancel-signup', 'POST');
      const bulkResponse = page.waitForResponse(origin + '/api/work/notices/read-through');
      await hub.getByText('将本次查询之前的通知标为已读', { exact: true }).click();
      const bulk = await bulkResponse;
      assert.equal(bulk.status(), 200);
      assert.equal(bulk.request().postDataJSON().through, beforeBatch.through);
      await expect(hub.getByText('活动报名已取消', { exact: true })).toBeVisible();
      await expect(count(1)).toBeVisible();
      await expect(badge).toHaveText(/业务通知\s*1/);
      assert.deepEqual((await inbox()).items.map(row => row.message), ['活动报名已取消']);
      await page.screenshot({ path: path.join(output, platform + '-work-notices.png'), fullPage: true });
      checks.push(platform + ': batch read preserves the notification created after the displayed snapshot');
    } finally { await context.close(); }
  }
}
async function verifyRailModerator(browser, errors, checks) {
  const token = process.env.SHUYANG_TEST_ADMIN_TOKEN;
  const memberId = process.env.SHUYANG_TEST_MEMBER_ID;
  const memberName = process.env.SHUYANG_TEST_MEMBER_NAME;
  if (!token && !memberId && !memberName) return; // Standalone public-page smoke checks need no account.
  assert(token && memberId && memberName, 'Complete disposable administrator/member fixture is required');
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, ignoreHTTPSErrors: true });
  try {
    await context.addInitScript(value => sessionStorage.setItem('shuyang_home_session', value), token);
    const page = await context.newPage();
    page.on('pageerror', error => errors.push('permissions: ' + error.message));
    await page.goto(origin + '/#admin');
    await page.getByRole('tab', { name: '会员与入会', exact: true }).click();
    const memberRow = page.locator('.member-mobile-row').filter({ hasText: memberName });
    await memberRow.getByRole('button', { name: '权限', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '账号权限', exact: true });
    await dialog.getByRole('combobox').selectOption('moderator');
    const boards = dialog.getByRole('listbox');
    await boards.selectOption(['淮新高铁']);
    const saved = page.waitForResponse(response => response.url() === origin + '/api/admin/members/' + memberId + '/access' && response.request().method() === 'POST');
    await dialog.getByRole('button', { name: '保存权限', exact: true }).click();
    const response = await saved;
    assert.equal(response.status(), 200, 'Moderator permission save succeeds');
    const updated = (await response.json()).data;
    assert.equal(updated.role, 'moderator', 'Member becomes a moderator');
    assert.deepEqual(updated.forumBoards, ['淮新高铁'], 'Save grants only the selected railway board');
    await dialog.waitFor({ state: 'hidden' });
    // Read the persisted member independently of the form and its save response.
    const stored = await page.evaluate(async id => {
      const result = await fetch('/api/admin/members', { headers: { Authorization: 'Bearer ' + sessionStorage.getItem('shuyang_home_session') } });
      const body = await result.json();
      const member = Array.isArray(body.data) ? body.data.find(item => item.id === id) : null;
      return { status: result.status, role: member?.role, boards: member?.forumBoards };
    }, memberId);
    assert.equal(stored.status, 200, 'Administrator can read persisted permissions');
    assert.equal(stored.role, 'moderator', 'Persisted role is moderator');
    assert.deepEqual(stored.boards, ['淮新高铁'], 'No additional board permission is persisted');
    await page.reload();
    await page.getByRole('tab', { name: '会员与入会', exact: true }).click();
    await memberRow.getByRole('button', { name: '权限', exact: true }).click();
    await boards.waitFor();
    assert.deepEqual(await boards.evaluate(select => Array.from(select.selectedOptions, option => option.value)), ['淮新高铁'], 'Reopened permission form retains the exact selected board');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'Permissions page fits the phone width');
    assert.equal(await dialog.evaluate(element => {
      const rect = element.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth + 1 && element.scrollWidth <= element.clientWidth + 1;
    }), true, 'Permissions dialog fits the phone width');
    await dialog.getByRole('button', { name: '保存权限', exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, 'permissions-phone.png'), fullPage: true });
    checks.push('permissions: railway-only moderator grant through UI, persistence and 390px dialog');
  } finally { await context.close(); }
}
async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.SHUYANG_CHROMIUM_PATH });
  const errors = [], failures = [], checks = [];
  try {
    // The proxy uses a generated local certificate. The Python checks validate it with its CA.
    for (const [name, suffix] of [['web', '/#home'], ['h5', '/mobile/']]) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, ignoreHTTPSErrors: true });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(name + ': ' + error.message));
      page.on('response', response => {
        if (response.url().startsWith(origin) && response.status() >= 400 && !response.url().includes('/api/')) failures.push(response.url());
      });
      await page.goto(origin + suffix);
      await page.locator('.community-title').waitFor();
      if (name === 'h5') await page.locator('.community-shortcuts uni-image > img').first().waitFor({ state: 'attached' });
      await page.waitForFunction(() => [...document.images].filter(img => img.getClientRects().length).every(img => img.complete));
      const images = await page.locator('img').evaluateAll(items => items.filter(img => img.getClientRects().length && (!img.complete || !img.naturalWidth)).map(img => img.src));
      assert.deepEqual(images, [], name + ': visible images load');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, name + ': phone layout fits');
      assert.equal(await page.locator('.demo-toolbar').count(), 0, name + ': no demo controls');
      if (name === 'h5') {
        const staticUrls = await page.locator('img').evaluateAll(items => items.map(img => img.src).filter(src => src.includes('/static/')));
        assert(staticUrls.length > 0 && staticUrls.every(src => src.startsWith(origin + '/mobile/static/')), 'H5 images stay under /mobile/: ' + JSON.stringify(staticUrls));
      }
      await page.screenshot({ path: path.join(output, name + '-phone.png'), fullPage: true });
      checks.push(name + ': production home, images, phone layout and demo isolation');
      await context.close();
    }
    await verifyRailModerator(browser, errors, checks);
    await verifyCalendar(browser, errors, checks);
    await verifyWorkCenter(browser, errors, checks);
    assert.deepEqual(errors, [], 'No browser exceptions');
    assert.deepEqual(failures, [], 'No failed static assets');
    fs.writeFileSync(path.join(output, 'browser-result.json'), JSON.stringify({ checks, errors, failures }, null, 2));
    checks.forEach(check => console.log('PASS: ' + check));
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error);process.exitCode = 1; });
