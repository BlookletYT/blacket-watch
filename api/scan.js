import { runScan, db } from '../lib/scan.js';
// anyone may start a scan, but only one per minute
export default async function handler(req, res) {
  try {
    if (!await db('SET', 'lock', '1', 'NX', 'EX', 120)) return res.status(429).json({ error: 'Scanned a moment ago. Wait a minute and try again.' });
    res.json(await runScan());
  } catch (e) { res.status(500).json({ error: e.message }); }
}
