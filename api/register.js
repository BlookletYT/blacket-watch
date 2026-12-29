import { api } from '../lib/discord.js';
export default async function handler(req, res) {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).json({ error: 'Wrong key' });
  try {
    await api(`/applications/${process.env.DISCORD_APP_ID}/commands`, [
      { name: 'changes', description: 'Show the latest changes' },
      { name: 'status', description: 'File counts and last scan' },
      { name: 'scan', description: 'Scan dev.blacket.org now', default_member_permissions: '32' },
      { name: 'file', description: 'Search scanned files', options: [{ type: 3, name: 'name', description: 'Part of a file name', required: true }] }
    ], 'PUT');
    res.json({ ok: 'Commands registered' });
  } catch (e) { res.status(500).json({ error: e.message }); }
}
