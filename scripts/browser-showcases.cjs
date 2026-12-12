const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const driver = process.env.SHUYANG_PLAYWRIGHT_MODULE || path.resolve(__dirname, '../frontend/node_modules/playwright');
const { chromium } = require(driver), { expect } = require(driver + '/test');
const root = path.resolve(__dirname, '../frontend/dist-demo');
const out = path.resolve(__dirname, '../docs/screenshots/release-2.1.0');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
async function run() {
  fs.mkdirSync(out, { recursive: true });
  const leaks = [], errors = [], checks = [];
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname.startsWith('/api/')) leaks.push(pathname);
    if (!pathname.startsWith('/shuyang-home/')) { res.writeHead(404);res.end();return; }
    const relative = pathname.slice('/shuyang-home/'.length) || 'index.html', file = path.resolve(root, relative);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404);res.end();return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address(), url = `http://127.0.0.1:${address.port}/shuyang-home/`;
  let browser;
  try { browser = await chromium.launch({ headless: true, ...(process.env.SHUYANG_CHROMIUM_PATH ? { executablePath: process.env.SHUYANG_CHROMIUM_PATH } : {}) }); }
  catch (error) { await new Promise(resolve => server.close(resolve));throw error; }
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  page.setDefaultTimeout(12000);page.on('pageerror', error => errors.push(error.message));
  const check = name => { checks.push(name);console.log('PASS: ' + name); };
  const captureHub = async filename => {
    const overlays = await page.addStyleTag({ content: '.demo-toolbar,.mobile-nav{display:none!important}' });
    await page.locator('.showcase-hub').screenshot({ path: path.join(out, filename), animations: 'disabled' });
    await overlays.evaluate(element => element.remove());
  };
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.demo-toolbar')).toContainText('虚构样例');
    await page.getByRole('button', { name: '本次关闭' }).click();
    await page.goto(new URL('#talent', page.url()).toString());
    await expect(page.locator('.showcase-hub')).toContainText('沭阳英才');
    await expect(page.locator('.showcase-hub')).toContainText('沭阳英才');
    await expect(page.locator('.showcase-card-summary')).toContainText('不对应真实人物');
    await captureHub('talent-directory.png');
    check('talent directory is reachable from the home page and demo people are clearly labeled');

    await page.getByRole('button', { name: /查看人才介绍示例的介绍/ }).click();
    await expect(page.locator('.showcase-detail')).toContainText('人物介绍');
    await expect(page.locator('.showcase-detail')).toContainText('平台虚构演示资料');
    check('talent detail displays its source and professional profile');
    await page.getByRole('button', { name: /返回沭阳英才/ }).click();

    await page.getByRole('button', { name: /沭商汇/ }).first().click();
    await expect(page.locator('.showcase-hub')).toContainText('沭商汇');
    await expect(page.locator('.showcase-card-summary')).toContainText('不对应真实企业');
    await captureHub('merchant-directory.png');
    check('merchant directory separates the entrepreneur and company fields');
    await page.getByPlaceholder('姓名、企业名称或业务关键词').fill('合作');
    await page.getByRole('button', { name: '查询', exact: true }).click();
    await expect(page.locator('.showcase-card')).toHaveCount(1);
    check('merchant search finds business introductions by their service details');

    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await captureHub('merchant-phone.png');
    check('mobile merchant directory fits a 390px viewport without horizontal overflow');
    await page.setViewportSize({ width: 320, height: 700 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.goto(new URL('#talent', page.url()).toString());
    await expect(page.locator('.showcase-hub')).toContainText('沭阳英才');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    check('talent and merchant directories fit a narrow 320px viewport');
    await page.setViewportSize({ width: 390, height: 844 });
    await captureHub('talent-phone.png');

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByLabel('演示身份', { exact: true }).selectOption('guest');
    await expect(page.getByRole('button', { name: '登录 / 加入', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '登录 / 加入', exact: true }).click();
    await expect(page.locator('.login-landscape')).toBeVisible();
    const scenes = page.locator('.login-landscape-backdrop img');
    await expect.poll(() => scenes.first().evaluate(img => img.naturalWidth > 0)).toBe(true);
    await expect(page.locator('.login-landscape-backdrop img.current')).toHaveCount(1);
    await expect(page.getByRole('heading', { name: '会员登录', exact: true })).toBeVisible();
    await expect(page.locator('.login-landscape-copy h2')).toHaveCSS('color', 'rgb(255, 250, 241)');
    await page.screenshot({ path: path.join(out, 'full-screen-homecoming-login.png'), fullPage: false, animations: 'disabled' });
    await page.getByRole('button', { name: '切换到沭阳县城' }).click();
    await expect.poll(() => page.locator('.login-landscape-backdrop img.current').getAttribute('src')).toContain('shuyang-city-view');
    await page.getByRole('button', { name: '暂停', exact: true }).click();
    await expect(page.getByRole('button', { name: '播放', exact: true })).toBeVisible();
    check('login scenes load, switch, pause and preserve the existing login form');
    await page.getByRole('button', { name: '关闭弹窗', exact: true }).click();

    await page.getByLabel('演示身份', { exact: true }).selectOption('demo-admin');
    await expect(page.getByRole('button', { name: /管理工作台/ })).toBeVisible();
    await page.getByRole('button', { name: /管理工作台/ }).click();
    await page.getByRole('tab', { name: '内容与活动' }).click();
    await page.getByRole('tab', { name: '沭阳英才' }).click();
    await page.getByRole('button', { name: '新增人物介绍', exact: true }).click();
    const editor = page.locator('.showcase-editor');
    await editor.locator('.showcase-edit-grid label').nth(0).locator('input').fill('栏目照片授权示例');
    const firstImage = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2QAAAAASUVORK5CYII=', 'base64');
    await page.locator('.photo-field input[type="file"]').setInputFiles({ name: 'first-cover.png', mimeType: 'image/png', buffer: firstImage });
    await expect(page.locator('.photo-state')).toContainText('已上传');
    await page.getByRole('button', { name: '保存草稿', exact: true }).click();
    const readManagedShowcases = async () => page.evaluate(async () => {
      const response = await fetch('/api/admin/showcases?kind=talent', { headers: { Authorization: 'Bearer demo-admin' } });
      if (!response.ok) throw new Error(`Admin showcase request failed: ${response.status}`);
      const payload = await response.json();
      if (!Array.isArray(payload.data)) throw new Error('Admin showcase response is missing its list');
      return payload.data;
    });
    let managed = await readManagedShowcases(), preserved = managed.find(row => row.name === '栏目照片授权示例');
    expect(preserved?.status).toBe('draft');expect(preserved?.coverId).toBeTruthy();
    const firstCover = preserved.coverId;
    await page.getByRole('button', { name: '编辑栏目照片授权示例', exact: true }).click();
    await page.locator('.photo-field input[type="file"]').setInputFiles({ name: 'temporary-cover.png', mimeType: 'image/png', buffer: Buffer.from(firstImage) });
    await expect(page.locator('.photo-state')).toContainText('已上传');
    await page.getByRole('button', { name: '移除照片 temporary-cover.png', exact: true }).click();
    await page.getByRole('button', { name: '保存草稿', exact: true }).click();
    managed = await readManagedShowcases();preserved = managed.find(row => row.name === '栏目照片授权示例');
    expect(preserved.coverId).toBe(firstCover);
    await page.getByRole('button', { name: '编辑栏目照片授权示例', exact: true }).click();
    await editor.locator('.showcase-edit-grid label').nth(1).locator('input').fill('社区医生');
    await editor.locator('.showcase-edit-grid label').nth(3).locator('input').fill('公共卫生');
    await editor.locator('.showcase-edit-grid label').nth(4).locator('input').fill('宿迁');
    await editor.getByPlaceholder(/用 10–300 字/).fill('长期参与社区公共卫生服务，帮助乡亲了解健康常识和就医渠道。');
    await editor.getByPlaceholder('至少 20 字。介绍真实经历与专业背景；可分段填写。').fill('这是经本人授权发布的栏目演示介绍，用于验证管理员可以将真实供稿审核后公开展示。');
    await editor.locator('textarea').last().fill('本人确认已核实资料，并授权公开展示。');
    await editor.getByLabel('已核实资料，并取得人物、企业及照片的公开展示授权。').check();
    const toolbarStyle = await page.addStyleTag({ content: '.demo-toolbar{display:none!important}' });
    await page.locator('.showcase-manager').screenshot({ path: path.join(out, 'talent-management.png'), animations: 'disabled' });
    await toolbarStyle.evaluate(element => element.remove());
    await page.getByRole('button', { name: '审核并发布', exact: true }).click();
    managed = await readManagedShowcases();preserved = managed.find(row => row.name === '栏目照片授权示例');
    expect(preserved.status).toBe('published');expect(preserved.coverId).toBe(firstCover);
    await page.getByLabel('演示身份', { exact: true }).selectOption('guest');
    await page.goto(new URL('#talent', page.url()).toString());
    const publishedCard = page.locator('.showcase-card').filter({ hasText: '栏目照片授权示例' });
    await expect(publishedCard).toContainText('社区医生');
    await expect(publishedCard.locator('img[alt="栏目照片授权示例的人物照片"]')).toHaveCount(1);
    check('admin drafts and uploads a cover, cancelling a replacement preserves it, then consented publication appears publicly');

    await expect(page.locator('.content')).toHaveAttribute('aria-busy', 'false');
    expect(leaks).toEqual([]);expect(errors).toEqual([]);
    check('showcase and login browser flow has no uncaught errors or host API requests');
    fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ checks, leaks, errors }, null, 2));
    if (fs.existsSync(path.join(out, 'failure.png'))) fs.unlinkSync(path.join(out, 'failure.png'));
    console.log(`${checks.length}/${checks.length} browser checks passed; screenshots saved to ${out}`);
  } catch (error) {
    await page.screenshot({ path: path.join(out, 'failure.png'), fullPage: true });throw error;
  } finally { await browser.close();await new Promise(resolve => server.close(resolve)); }
}
run().catch(error => { console.error(error);process.exitCode = 1; });
