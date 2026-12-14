// Daily rebuild for scheduled blog posts (Vercel Cron -> this function -> Vercel Deploy Hook).
//
// vercel.json schedules a GET to /api/blog-rebuild at 23:00 UTC (= 06:00 Asia/Saigon, UTC+7).
// The function checks the call really comes from Vercel Cron (Authorization: Bearer <CRON_SECRET>),
// then POSTs the deploy hook URL, which starts a fresh production build of main. The build decides
// which posts are live from their frontmatter `date` and today's date in Asia/Saigon, so a post
// dated that day appears once this rebuild finishes.
//
// Environment variables (set in the Vercel project, Production):
//   CRON_SECRET              random string; Vercel Cron sends it automatically as a Bearer token.
//   VERCEL_DEPLOY_HOOK_URL   deploy hook for the `main` branch (Vercel > Settings > Git > Deploy Hooks).
// Neither value is ever returned or logged.

import crypto from 'node:crypto';

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'method not allowed' });

  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error('[blog-rebuild] CRON_SECRET is not set; refusing to run');
    return res.status(503).json({ ok: false, error: 'not configured' });
  }
  if (!safeEqual(req.headers.authorization || '', `Bearer ${secret}`)) {
    return res.status(401).json({ ok: false, error: 'unauthorized' });
  }

  const hook = process.env.VERCEL_DEPLOY_HOOK_URL;
  if (!hook) {
    console.error('[blog-rebuild] VERCEL_DEPLOY_HOOK_URL is not set; no rebuild triggered');
    return res.status(503).json({ ok: false, error: 'not configured' });
  }

  try {
    const r = await fetch(hook, { method: 'POST' });
    let job = null;
    try {
      const body = await r.json();
      job = body && body.job ? { id: body.job.id, state: body.job.state } : null;
    } catch {
      /* deploy hook may return no JSON */
    }
    if (!r.ok) {
      console.error(`[blog-rebuild] deploy hook answered HTTP ${r.status}`);
      return res.status(502).json({ ok: false, error: `deploy hook HTTP ${r.status}` });
    }
    console.log(`[blog-rebuild] rebuild triggered (deploy hook HTTP ${r.status}${job ? `, job ${job.id} ${job.state}` : ''})`);
    return res.status(200).json({ ok: true, triggered: true, job });
  } catch (e) {
    console.error(`[blog-rebuild] deploy hook request failed: ${e && e.name ? e.name : 'error'}`);
    return res.status(502).json({ ok: false, error: 'deploy hook request failed' });
  }
}
