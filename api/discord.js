import { createPublicKey, verify } from 'node:crypto';
import { waitUntil } from '@vercel/functions';
import { db, runScan } from '../lib/scan.js';
import { api, card, changeCard } from '../lib/discord.js';

function genuine(req, body) {
  try {
    const key = createPublicKey({ key: Buffer.from('302a300506032b6570032100' + process.env.DISCORD_PUBLIC_KEY, 'hex'), format: 'der', type: 'spki' });
    return verify(null, Buffer.from(req.headers.get('x-signature-timestamp') + body), key, Buffer.from(req.headers.get('x-signature-ed25519'), 'hex'));
  } catch { return false; }
}
const reply = data => Response.json({ type: 4, data });

async function scanAndReport(i) {
  let text;
  try {
    if (!await db('SET', 'lock', '1', 'NX', 'EX', 90)) text = 'A scan is already running.';
    else try { const r = await runScan(); text = `${r.files} files checked, ${r.changes} changes.`; } finally { await db('DEL', 'lock'); }
  } catch (e) { text = `Scan failed: ${e.message}`; }
  await api(`/webhooks/${i.application_id}/${i.token}/messages/@original`, card('Scan', text), 'PATCH');
}

export async function POST(req) {
  const body = await req.text();
  if (!genuine(req, body)) return new Response('bad signature', { status: 401 });
  const i = JSON.parse(body);
  if (i.type === 1) return Response.json({ type: 1 });
  const { name, options = [] } = i.data;
  if (name === 'scan') { waitUntil(scanAndReport(i)); return Response.json({ type: 5 }); }
  if (name === 'changes') {
    const last = await db('LINDEX', 'history2', 0);
    return reply(last ? changeCard(JSON.parse(last)) : card('Blacket update', 'No changes recorded yet.'));
  }
  const snap = JSON.parse(await db('GET', 'snapshot2') || 'null');
  if (!snap) return reply(card('Blacket Watch', 'No scan yet. Run /scan first.'));
  const all = Object.entries(snap.files);
  if (name === 'file') {
    const q = String(options[0].value).toLowerCase();
    const hits = all.filter(([p]) => p.toLowerCase().includes(q));
    const pic = hits.find(([p]) => /\.(png|jpe?g|gif|webp)$/i.test(p));
    return reply(card('File search', hits.slice(0, 15).map(([p, f]) => `[${p.slice(-60)}](${f.url.split('#')[0]})`).join('\n') || 'No matching files.', [], pic ? { thumbnail: { url: pic[1].url } } : {}));
  }
  const n = t => `${all.filter(([, f]) => f.type === t).length}`;
  return reply(card('Blacket Watch', '', [
    { name: '__**`Code files`**__', value: n('code'), inline: true },
    { name: '__**`Assets`**__', value: n('asset'), inline: true },
    { name: '__**`Last scan`**__', value: `<t:${Math.floor(snap.at / 1000)}:R>`, inline: true }
  ]));
}
