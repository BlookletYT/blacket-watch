import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { announce } from './discord.js';
import { clean } from './clean.js';
import { readFileSync } from 'node:fs';
// asset paths known from the site's static folder, checked even if no code spells them out
const KNOWN = JSON.parse(readFileSync(new URL('./known.json', import.meta.url)));

const ROOTS = (process.env.TARGET_URL || 'https://dev.blacket.org/,https://dev-build.blacket.org/').split(',');
const ROOT = ROOTS[0];
const BASES = process.env.ASSET_BASES?.split(',') || ROOTS.flatMap(r => [r, r + 'static/']);
const CODE = /\.(m?js|jsx|tsx?|s?css|sass|less|json|map|html)(\?|$)/i;
const REF = /["'`(=]\s*((?:https?:\/\/|\.{0,2}\/)?[\w@.\-/]+\.(?:m?js|jsx|tsx?|s?css|sass|less|json|png|jpe?g|gif|webp|svg|ico|glb|gltf|fbx|obj|bin|mp3|ogg|wav|mp4|webm|woff2?|ttf|otf))(?=["'`)?#\s>])/gi;
// quoted file names that contain spaces
const SPACED = /["'`]([^"'`\n<>(){}=;]{1,100} [^"'`\n<>(){}=;]{0,60}\.(?:png|jpe?g|gif|webp|svg|glb|gltf|fbx|mp3|ogg|wav|mp4|webm))["'`]/gi;
const sha = s => createHash('sha1').update(s).digest('hex').slice(0, 16);
// index-AbC12345.js and index_XyZ98765.js count as the same file
const stable = p => p.replace(/[-_.](?=[\w-]{8}\.)(?=[\w-]*[A-Z0-9])[\w-]{8}(?=\.(js|css)(\.map)?$)/, '');

let client;
// works with Vercel's "Redis" (REDIS_URL) and with Upstash (REST URL + token)
export async function db(...cmd) {
  const env = process.env;
  const find = end => env[Object.keys(env).find(k => k.endsWith(end))];
  const url = find('KV_REST_API_URL') || find('UPSTASH_REDIS_REST_URL');
  if (url) {
    const token = find('KV_REST_API_TOKEN') || find('UPSTASH_REDIS_REST_TOKEN');
    const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(cmd) });
    const j = await r.json();
    if (j.error) throw new Error(j.error);
    return j.result;
  }
  const tcp = find('REDIS_URL');
  if (!tcp) throw new Error('No database. Connect one under Storage in Vercel, then redeploy.');
  client ||= (async () => {
    const { createClient } = await import('redis');
    const c = createClient({ url: tcp });
    c.on('error', e => console.error(e.message));
    await c.connect();
    return c;
  })().catch(e => { client = null; throw e; });
  return (await client).sendCommand(cmd.map(String));
}
const get = url => fetch(url, { headers: { 'user-agent': 'blacket-watch' }, cache: 'no-store', signal: AbortSignal.timeout(12000) });
const allowed = u => u.hostname.endsWith('blacket.org') || u.href.includes('/file/blacket-media/');

async function pool(items, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: 10 }, async () => { while (i < items.length) await fn(items[i++]); }));
}

async function crawl() {
  const files = {}, bodies = {}, seen = new Set(), assets = new Set(), failed = new Set();
  let queue = [...ROOTS], embedded = 0;
  const api = new Set();
  // files from the second site are filed under its host name
  const label = u => (u.origin === new URL(ROOT).origin ? '' : u.host + '/') + (u.pathname.slice(1) || 'index.html');
  const add = (ref, from) => {
    let list;
    try { list = /^(https?:|\.|\/)/.test(ref) ? [new URL(ref, from)] : [new URL(ref, from), ...BASES.map(b => new URL(ref, b))]; } catch { return; }
    for (const u of list) {
      if (!allowed(u) || /\/(cdn-cgi|node_modules|@vite|@react-refresh)/.test(u.pathname)) continue;
      if (CODE.test(u.pathname)) queue.push(u.href); else assets.add(u.href);
    }
  };
  const store = (name, url, text) => {
    const key = stable(name);
    const id = files[key] && files[key].url !== url ? name : key;
    files[id] = { url, name, hash: sha(text), size: text.length, type: 'code' };
    bodies[id] = text;
  };
  while (queue.length && seen.size < 1500) {
    const batch = [...new Set(queue)].filter(u => !seen.has(u));
    queue = [];
    batch.forEach(u => seen.add(u));
    await pool(batch, async url => {
      try {
        const r = await get(url);
        const html = (r.headers.get('content-type') || '').includes('text/html');
        if (!r.ok) { if (ROOTS.includes(url)) { failed.add(url); if (url !== ROOT) return; throw new Error(`${ROOT} returned ${r.status}`); } if (r.status !== 404) failed.add(url); return; }
        if (html && !ROOTS.includes(url)) return; // single-page-app fallback, not a real file
        let text = html ? clean(await r.text()) : await r.text();
        // the dev server appends a source map holding the original file: save the original
        const inline = text.match(/\/[\/*]# sourceMappingURL=data:[^,]*base64,([\w+\/=]+)(\s*\*\/)?\s*$/);
        let original;
        if (inline) {
          text = text.slice(0, inline.index);
          try { const m = JSON.parse(Buffer.from(inline[1], 'base64')); if (m.sourcesContent?.length === 1) original = m.sourcesContent[0]; } catch {}
        }
        const path = label(new URL(url));
        for (const m of text.matchAll(/["'`](\/api\/[\w\-\/:.${}]*)/g)) api.add(m[1]);
        for (const m of text.matchAll(/\.(get|post|put|patch|delete)\(\s*["'`](\/[\w\-\/:.${}]+)/g)) api.add(m[1].toUpperCase() + ' ' + m[2]);
        if (path.endsWith('.map')) { // original source folders
          for (const [i, src] of (JSON.parse(text).sources || []).entries()) {
            const body = JSON.parse(text).sourcesContent?.[i];
            if (body && !src.includes('node_modules')) store('source/' + src.replace(/^(\.\.\/|\.\/|\/)+/, ''), url + '#' + i, body);
          }
          return;
        }
        store(path, url, original ?? text);
        for (const m of text.matchAll(REF)) add(m[1], url);
        for (const m of text.matchAll(SPACED)) add(m[1], url);
        // images, models and fonts written into the code itself
        for (const m of text.matchAll(/data:(?:image|model|font|audio)\/([\w-]+)[\w+.-]*;base64,[A-Za-z0-9+\/=]{200,}/g)) {
          if ((embedded += m[0].length) > 2e6) break;
          const host = path.startsWith('dev-build.') ? path.split('/')[0] + '/' : '';
          const name = `${host}embedded/${sha(m[0])}.${m[1]}`;
          files[name] = { url: m[0], name, hash: sha(m[0]), type: 'asset' };
        }
        for (const m of text.matchAll(/(?:from|import)\s*\(?\s*["'](\/src\/[^"'?]+)/g)) queue.push(new URL(m[1], url).href);
        if (/\.(m?js|css)$/.test(path)) queue.push(url.split('?')[0] + '.map');
      } catch (e) { failed.add(url); if (url === ROOT) throw e; }
    });
  }
  for (const root of ROOTS) for (const p of KNOWN) assets.add(new URL('static/' + p, root).href);
  await pool([...assets].slice(0, 3000), async url => {
    try {
      const r = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(8000) });
      if (r.status === 404 || r.status === 403 || (r.headers.get('content-type') || '').includes('text/html')) return;
      if (!r.ok) return failed.add(url);
      const name = decodeURIComponent(label(new URL(url)));
      files[name] = { url, name, hash: r.headers.get('etag') || r.headers.get('content-length') || '', type: 'asset' };
    } catch { failed.add(url); }
  });
  if (api.size) store('api-endpoints.txt', ROOT, [...api].sort().join('\n'));
  return { files, bodies, failed };
}

const pieces = s => s.split(/\n|(?<=[;{}])/).map(x => x.trim()).filter(Boolean);
function lineDiff(a, b) {
  const only = (x, y) => {
    const n = new Map();
    for (const l of pieces(y)) n.set(l, (n.get(l) || 0) + 1);
    return pieces(x).filter(l => { const c = n.get(l); if (c) n.set(l, c - 1); return !c; });
  };
  const add = only(b, a), del = only(a, b);
  const cut = l => l.slice(0, 30).map(s => s.slice(0, 220));
  return { add: cut(add), del: cut(del), adds: add.length, dels: del.length };
}

export async function runScan() {
  const prev = JSON.parse(await db('GET', 'snapshot2') || 'null');
  const { files, bodies, failed } = await crawl();
  // a timeout or server error must not show up as a removal
  for (const [k, f] of Object.entries(prev?.files || {}))
    if (!files[k] && failed.has(f.url.split('#')[0])) files[k] = f;
  const changes = [];
  for (const [k, f] of Object.entries(files)) {
    const old = prev?.files[k];
    if (old && old.hash === f.hash) continue;
    const c = { path: k, url: f.url, type: f.type, kind: old ? 'changed' : 'added' };
    if (bodies[k] !== undefined) {
      if (old) {
        const z = await db('GET', 'body:' + k);
        if (z) Object.assign(c, lineDiff(gunzipSync(Buffer.from(z, 'base64')).toString(), bodies[k]));
      }
      await db('SET', 'body:' + k, gzipSync(bodies[k]).toString('base64'));
    }
    if (prev) changes.push(c);
  }
  for (const [k, f] of Object.entries(prev?.files || {}))
    if (!files[k]) { changes.push({ path: k, url: f.url, type: f.type, kind: 'removed' }); await db('DEL', 'body:' + k); }
  const at = Date.now();
  await db('SET', 'snapshot2', JSON.stringify({ at, files }));
  if (changes.length) {
    await db('LPUSH', 'history2', JSON.stringify({ at, changes: changes.slice(0, 300), total: changes.length }));
    await db('LTRIM', 'history2', 0, 49);
    await announce({ at, changes, total: changes.length }).catch(e => console.error(e.message));
  }
  return { at, files: Object.keys(files).length, changes: changes.length, failed: failed.size };
}
