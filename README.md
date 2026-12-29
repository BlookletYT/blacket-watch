# Blacket Watch
1. Push this folder to a public GitHub repo and import it into Vercel (preset: Other).
2. Vercel project > Storage > add Upstash Redis, connect it, then Redeploy.
3. Open your site and press Scan now.
4. Automatic scans: GitHub repo > Settings > Secrets and variables > Actions > add SITE_URL (no slash at the end).

The Discord bot also needs CRON_SECRET (any long password) in Vercel.

Change the interval in .github/workflows/scan.yml. GitHub may run it late.
Optional variables: TARGET_URL, ASSET_BASES (comma-separated folders that relative image paths belong to, e.g. https://dev.blacket.org/,https://dev.blacket.org/content/).

## Discord bot
1. discord.com/developers/applications > New Application. Copy Application ID, Public Key, and the Bot token.
2. In Vercel add DISCORD_APP_ID, DISCORD_PUBLIC_KEY, DISCORD_TOKEN, DISCORD_CHANNEL_ID (for alerts). Redeploy.
3. General Information > Interactions Endpoint URL: https://YOUR-APP.vercel.app/api/discord > Save.
4. Installation: add the bot to your server with scopes bot + applications.commands, permissions View Channel, Send Messages, Embed Links.
5. Register commands (PowerShell):
   Invoke-RestMethod https://YOUR-APP.vercel.app/api/register -Headers @{Authorization="Bearer YOUR_CRON_SECRET"}
