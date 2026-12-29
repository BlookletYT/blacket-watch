// Cloudflare adds a bot-check script with a new ID on every visit. It is not part of the site.
export const clean = html => html.replace(/<script\b[^>]*>(?:(?!<\/script>)[\s\S])*?(?:__CF\$cv\$params|cdn-cgi\/challenge-platform)(?:(?!<\/script>)[\s\S])*<\/script>/g, '');
