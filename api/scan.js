import { runScan, db } from '../lib/scan.js';
export default async function handler(req, res) {
  const key = process.env.CRON_SECRET;
  if (!key || req.headers.authorization !== `Bearer ${key}`) return res.status(401).json({ error: 'Wrong or missing scan key' });
  try {
    if (!await db('SET', 'lock', '1', 'NX', 'EX', 90)) return res.status(409).json({ error: 'A scan is already running' });
    try { res.json(await runScan()); } finally { await db('DEL', 'lock'); }
  } catch (e) { res.status(500).json({ error: e.message }); }
}
