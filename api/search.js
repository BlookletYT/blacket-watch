import { gunzipSync } from 'node:zlib';
import { db } from '../lib/scan.js';
export default async function handler(req, res) {
  try {
    const q = String(req.query.q || '').toLowerCase();
    if (q.length < 3) return res.status(400).json({ error: 'Type at least 3 characters' });
    const files = JSON.parse(await db('GET', 'snapshot2') || 'null')?.files || {};
    const paths = Object.keys(files).filter(k => files[k].type === 'code'), results = [];
    for (let at = 0; at < paths.length && results.length < 60; at += 40) {
      const group = paths.slice(at, at + 40);
      const bodies = await db('MGET', ...group.map(p => 'body:' + p));
      bodies.forEach((z, n) => {
        if (!z) return;
        const body = gunzipSync(Buffer.from(z, 'base64')).toString(), low = body.toLowerCase(), hits = [];
        for (let i = low.indexOf(q); i >= 0 && hits.length < 3; i = low.indexOf(q, i + q.length))
          hits.push(body.slice(Math.max(0, i - 80), i + q.length + 80).replace(/\s+/g, ' '));
        if (hits.length) results.push({ path: group[n], hits });
      });
    }
    res.json({ results });
  } catch (e) { res.status(500).json({ error: e.message }); }
}
