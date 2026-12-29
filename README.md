# Blacket Watch
1. Put this folder in a GitHub repo (keep the .github folder) and import it into Vercel. Framework preset: Other.
2. In the Vercel project: Storage > add Upstash Redis and connect it.
3. Settings > Environment Variables: CRON_SECRET = a long random password. Redeploy.
4. GitHub repo > Settings > Secrets and variables > Actions: add CRON_SECRET (same value) and SITE_URL (https://your-app.vercel.app, no trailing slash).
5. Open the site, type the key, press Scan now. The first scan is the starting point.

Change the interval in .github/workflows/scan.yml. GitHub may run it late.
Optional variables: TARGET_URL, ASSET_BASES (comma-separated folders that relative image paths belong to, e.g. https://dev.blacket.org/,https://dev.blacket.org/content/).
