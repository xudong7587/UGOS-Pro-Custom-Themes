// Run with node test/updater.cjs dist chromium|webkit. Network requests are
// handled by fixture.cjs and the two more specific, in-memory routes below.
'use strict';
const assert = require('node:assert/strict');
const {generateKeyPairSync, sign} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {resolve} = require('node:path');
const {run, profile, open, origin, sha} = require('./fixture.cjs');

const dist = resolve(process.argv[2]);
const read = file => readFileSync(resolve(dist, file), 'utf8');
const pinned = 'zov2gJVTXM2UBh0wi-2Km_xP9XP3ZDnYem_z44ie6oA';
const {publicKey, privateKey} = generateKeyPairSync('ed25519');
const bootstrap = read('desktop.js');
assert(bootstrap.includes(pinned), 'missing update verification key');
const script = bootstrap.replaceAll(pinned, publicKey.export({format:'jwk'}).x)
  .replaceAll('https://ugos-placeholder.invalid', origin)
  .replaceAll('__UGOS_DEFAULT_THEME__', 'nas-soft');
const source = read('program.mjs') + '\nglobalThis.__programLoaded = true;\n';
const changed = source + 'globalThis.__unverified = true;\n';
const feed = 'https://raw.githubusercontent.com/xudong7587/UGOS-Pro-Custom-Themes/main/updates/';
const cache = 'sunny-ugos-program-v1';
const builtin = require('../package.json').version;
const newer = builtin.replace(/\d+$/,n=>String(Number(n)+1));

function release(version, body) {
  const sha256 = sha(body);
  const message = Buffer.from('ugos-web/1/81070/' + version + '/' + sha256);
  const signature = sign(null, message, privateKey).toString('base64');
  return {version, sha256, signature};
}

run(async browser => {
  const page = await profile(browser);
  const ctx = page.context();
  const requests = [], errors = [];
  const valid = release(newer, source);
  const invalid = {...valid, sha256:sha(changed)}; // Valid code hash but a signature for another hash.
  let manifest, body;
  await ctx.route(origin + '/desktop/static/desktop.js', route =>
    route.fulfill({body:script, contentType:'text/javascript'}));
  await ctx.route(feed + '**', route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.slice(new URL(feed).pathname.length);
    requests.push(path);
    const headers = {'access-control-allow-origin':'*', 'cache-control':'no-store'};
    if (request.method() !== 'GET' || ['authorization','cookie','referer'].some(h => request.headers()[h]))
      errors.push('unexpected request method or private headers');
    if (path === 'stable.json' && /^\?check=\d+$/.test(url.search))
      return route.fulfill({headers, json:manifest});
    if (path === 'programs/' + manifest.sha256 + '.mjs')
      return route.fulfill({headers, body, contentType:'text/javascript'});
    errors.push('unexpected update URL ' + request.url());
    return route.abort();
  });

  const stored = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), cache);
  const setCache = (manifest, source) => page.evaluate(({key,manifest,source}) => {
    localStorage.setItem(key, JSON.stringify({manifest, source}));
  }, {key:cache,manifest,source});
  const flags = () => page.evaluate(() => [!!window.__programLoaded, !!window.__unverified]);
  let frame;
  async function launch(version, button) {
    const before = requests.length;
    if (button) {
      await Promise.all([
        page.waitForEvent('framenavigated', f => f === page.mainFrame()),
        button.click()
      ]);
    } else await page.reload();
    frame = await open(page);
    const label = frame.locator('.si-program-version');
    await label.waitFor();
    assert((await label.innerText()).includes(version), 'active version should be ' + version);
    assert.deepEqual(await flags(), [version === newer,false], 'only execute the verified update');
    assert.equal(requests.length,before,'startup must not contact the update server');
  }

  async function check(meta, content, download, success = false) {
    manifest = meta;
    body = content;
    requests.length = 0;
    const button = frame.locator('.si-program-check');
    const lastPath = download ? 'programs/' + meta.sha256 + '.mjs' : 'stable.json';
    await Promise.all([
      page.waitForResponse(response => response.url().startsWith(feed + lastPath)),
      button.click()
    ]);
    if (success) {
      await frame.locator('.si-program-reload').waitFor();
      assert((await frame.locator('.si-program-status').innerText()).includes(meta.version));
    } else {
      await frame.locator('.si-program-check:enabled').waitFor({state:'attached'});
      assert(!(await frame.locator('.si-program-reload').isVisible()));
    }
    assert.deepEqual(requests, download ? ['stable.json',lastPath] : ['stable.json']);
    assert.deepEqual(await flags(),[false,false],'a check must not execute downloaded code');
  }

  try {
    await launch(builtin);
    await check(release(builtin, source),source,false);
    assert.equal(await stored(),null);
    await check(invalid,changed,false);
    assert.equal(await stored(),null,'invalid signature');
    await check(valid,changed,true);
    assert.equal(await stored(),null,'invalid program hash');

    await check(valid,source,true,true);
    const saved = await stored();
    assert.deepEqual(saved?.manifest,valid);
    assert.equal(sha(saved.source),sha(source));
    await launch(newer,frame.locator('.si-program-reload'));
    await frame.locator('.si-program-reset').click();
    await page.waitForFunction(key => !localStorage.getItem(key),cache);
    await launch(builtin);

    // Recheck both signature and payload on every startup. Local storage
    // can be changed by another tab, even after a successful update.
    await setCache(valid,changed);
    await launch(builtin);
    await setCache(invalid,changed);
    await launch(builtin);
    assert.deepEqual(errors,[]);
  } finally {
    await ctx.close();
  }
});
