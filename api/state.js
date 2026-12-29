import { db } from '../lib/scan.js';
export default async function handler(req, res) {
  try {
    const snap = JSON.parse(await db('GET', 'snapshot') || 'null');
    const history = (await db('LRANGE', 'history', 0, 49)).map(JSON.parse);
    res.json({ at: snap?.at, files: Object.entries(snap?.files || {}).map(([path, f]) => ({ path, url: f.url, type: f.type })), history });
  } catch (e) { res.status(500).json({ error: e.message }); }
}
