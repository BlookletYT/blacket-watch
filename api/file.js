import { db } from '../lib/scan.js';
// passes through a scanned asset (only ones in the latest scan)
export default async function handler(req, res) {
  const f = JSON.parse(await db('GET', 'snapshot2') || 'null')?.files[req.query.path];
  if (!f) return res.status(404).end();
  const r = await fetch(f.url);
  res.status(r.status).setHeader('content-type', r.headers.get('content-type') || 'application/octet-stream');
  res.send(Buffer.from(await r.arrayBuffer()));
}
