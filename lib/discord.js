const site = () => process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
// set EMOJI_ADDED etc. to <:name:id> to use your own app emojis
const icon = k => process.env['EMOJI_' + k.toUpperCase()] || { added: '✅', removed: '❌', changed: '⚠️' }[k];
const head = t => `__**\`${t}\`**__`;

export const api = (path, body, method = 'POST') => fetch('https://discord.com/api/v10' + path, {
  method, headers: { authorization: `Bot ${process.env.DISCORD_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify(body)
}).then(async r => { if (!r.ok) throw new Error(`Discord ${r.status}: ${await r.text()}`); });

export function card(title, description = '', fields = [], extra = {}) {
  return {
    embeds: [{ title, description, fields, color: 0x2ecc40, ...extra }],
    components: site() ? [{ type: 1, components: [{ type: 2, style: 5, label: 'View Site', url: site() }] }] : [],
    allowed_mentions: { parse: [] }
  };
}

export function changeCard(h) {
  const of = k => h.changes.filter(c => c.kind === k);
  const fields = ['added', 'removed', 'changed'].filter(k => of(k).length).map(k => ({
    name: head(`${k[0].toUpperCase()}${k.slice(1)} (${of(k).length})`),
    value: (of(k).slice(0, 10).map(c => `${icon(k)} \`${c.path.slice(-70)}\``).join('\n') + (of(k).length > 10 ? `\n+${of(k).length - 10} more` : '')).slice(0, 1024)
  }));
  const pic = h.changes.find(c => c.kind === 'added' && c.url.startsWith('http') && /\.(png|jpe?g|gif|webp)$/i.test(c.path));
  return card('Blacket update', `${h.total} change${h.total === 1 ? '' : 's'} <t:${Math.floor(h.at / 1000)}:R>`, fields,
    { color: of('removed').length ? 0xe74c3c : 0x2ecc40, ...(pic && { thumbnail: { url: pic.url } }) });
}

export async function announce(h) {
  const { DISCORD_TOKEN, DISCORD_CHANNEL_ID } = process.env;
  if (DISCORD_TOKEN && DISCORD_CHANNEL_ID) await api(`/channels/${DISCORD_CHANNEL_ID}/messages`, changeCard(h));
}
