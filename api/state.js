import { db } from '../lib/scan.js';
import { gunzipSync } from 'node:zlib';
export default async function handler(req, res) {
  try {
    if (req.query.body) {
      const z = await db('GET', 'body:' + req.query.body);
      return z ? res.setHeader('content-type', 'text/plain; charset=utf-8').send(gunzipSync(Buffer.from(z, 'base64')).toString()) : res.status(404).end();
    }
    const snap = JSON.parse(await db('GET', 'snapshot2') || 'null');
    const history = (await db('LRANGE', 'history2', 0, 49)).map(JSON.parse);
    res.json({ at: snap?.at, files: Object.entries(snap?.files || {}).map(([path, f]) => ({ path, url: f.url, type: f.type, hash: f.hash })), archive: process.env.ARCHIVE_REPO || 'BlookletYT/blacket-watch-archive', history });
  } catch (e) { res.status(500).json({ error: e.message }); }
}
