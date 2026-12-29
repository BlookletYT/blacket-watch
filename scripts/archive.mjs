// Keeps every version of every file as name_v1.ext, name_v2.ext ... plus index.json.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { resolve, dirname, extname, sep } from 'node:path';

const root = resolve(process.argv[2]);
const state = await (await fetch(process.env.SITE_URL + '/api/state')).json();
if (!state.files?.length) { console.log('Nothing scanned yet', state.error || ''); process.exit(0); }
const index = JSON.parse(await readFile(resolve(root, 'index.json'), 'utf8').catch(() => '{}'));
const now = Date.now(), present = new Set();
let saved = 0, i = 0;

async function save(f) {
  present.add(f.path);
  const list = index[f.path] || [], last = list.at(-1);
  if (last && !last.removed && last.hash === f.hash) return;
  const n = list.filter(v => !v.removed).length + 1, ext = extname(f.path);
  const file = `${f.path.slice(0, f.path.length - ext.length)}_v${n}${ext}`;
  const out = resolve(root, file);
  if (!out.startsWith(root + sep) || file.startsWith('.git')) return;
  const url = f.type === 'code' ? `${process.env.SITE_URL}/api/state?body=${encodeURIComponent(f.path)}` : f.url;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(r.status);
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, Buffer.from(await r.arrayBuffer()));
    index[f.path] = [...list, { v: n, file, hash: f.hash, at: now }];
    saved++;
  } catch (e) { console.log('Will retry', f.path, e.message); }
}
await Promise.all(Array.from({ length: 8 }, async () => { while (i < state.files.length) await save(state.files[i++]); }));
for (const [path, list] of Object.entries(index))
  if (!present.has(path) && !list.at(-1).removed) { list.push({ removed: true, at: now }); saved++; }
if (saved) await writeFile(resolve(root, 'index.json'), JSON.stringify(index, null, 1));
console.log(`${saved} new versions`);
