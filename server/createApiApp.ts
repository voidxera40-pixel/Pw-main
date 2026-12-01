import express, { Request, Response } from 'express';

const UPSTREAM_BASE = 'https://gbstudypww.pages.dev';

function extractUpstreamHeaders(req: Request, extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'application/json, text/plain, */*',
    Origin: UPSTREAM_BASE,
    Referer: `${UPSTREAM_BASE}/`,
    ...extra,
  };

  // Forward anon_id cookie from client cookie or custom header
  const incomingCookie = req.headers.cookie || '';
  const customAnon = req.headers['x-gb-anon-id'];
  if (typeof customAnon === 'string' && customAnon.trim()) {
    headers.Cookie = `anon_id=${customAnon.trim()}`;
  } else if (incomingCookie) {
    headers.Cookie = incomingCookie;
  }

  return headers;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') return proto.split(',')[0].trim().toLowerCase() === 'https';
  return false;
}

function extractAnonIdFromCookies(cookies: string[]): string {
  for (const c of cookies) {
    const m = c.match(/(?:^|;\s*)anon_id=([^;]+)/);
    if (m?.[1]) return decodeURIComponent(m[1]);
  }
  return '';
}

function forwardSetCookies(upstreamRes: globalThis.Response, res: Response, req: Request): string {
  const getSetCookie = (upstreamRes.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
  const cookies = typeof getSetCookie === 'function' ? getSetCookie.call(upstreamRes.headers) : [];
  let anonId = '';
  if (cookies.length > 0) {
    anonId = extractAnonIdFromCookies(cookies);
    const https = isHttpsRequest(req);
    const sanitized = cookies.map((c) => {
      let out = c.replace(/;\s*Domain=[^;]+/gi, '');
      if (https) {
        if (!/;\s*SameSite=/i.test(out)) out += '; SameSite=None';
        if (!/;\s*Secure/i.test(out)) out += '; Secure';
      } else {
        out = out
          .replace(/;\s*Partitioned/gi, '')
          .replace(/;\s*SameSite=None/gi, '; SameSite=Lax')
          .replace(/;\s*Secure/gi, '');
      }
      return out;
    });
    res.setHeader('Set-Cookie', sanitized);
    if (anonId) {
      res.setHeader('X-GB-Anon-Id', anonId);
    }
  }
  return anonId;
}

function isEmptyDataJson(text: string): boolean {
  if (!text || text.length > 256) return false;
  try {
    const parsed = JSON.parse(text) as { data?: unknown };
    return Array.isArray(parsed?.data) && parsed.data.length === 0;
  } catch {
    return false;
  }
}

async function proxyJson(
  req: Request,
  res: Response,
  targetPath: string,
  timeoutMs = 20000,
  retryEmptyData = false
) {
  try {
    const url = `${UPSTREAM_BASE}${targetPath}`;
    const init: RequestInit = {
      method: req.method,
      headers: extractUpstreamHeaders(
        req,
        req.method !== 'GET' && req.method !== 'HEAD' ? { 'Content-Type': 'application/json' } : {}
      ),
      signal: AbortSignal.timeout(timeoutMs),
    };

    // Forward StudyBeePlayerShield headers if present
    for (const h of ['x-player-key', 'x-player-ts', 'x-player-nonce', 'x-player-proof']) {
      const val = req.headers[h];
      if (typeof val === 'string') {
        (init.headers as Record<string, string>)[h] = val;
      }
    }

    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body && Object.keys(req.body).length > 0) {
      init.body = JSON.stringify(req.body);
    }

    let upstreamRes = await fetch(url, init);
    let text = await upstreamRes.text();

    if (
      req.method === 'GET' &&
      (upstreamRes.status === 429 ||
        upstreamRes.status === 502 ||
        upstreamRes.status === 503 ||
        upstreamRes.status === 504 ||
        (retryEmptyData && upstreamRes.ok && isEmptyDataJson(text)))
    ) {
      await new Promise((r) => setTimeout(r, 280));
      upstreamRes = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
      text = await upstreamRes.text();
    }

    forwardSetCookies(upstreamRes, res, req);

    const contentType = upstreamRes.headers.get('content-type') || 'application/json';
    res.status(upstreamRes.status).setHeader('Content-Type', contentType).send(text);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upstream request failed';
    res.status(502).json({ success: false, message });
  }
}

async function mintFreshAnonId(req: Request): Promise<string> {
  try {
    const meRes = await fetch(`${UPSTREAM_BASE}/api/AboutMe`, {
      headers: {
        ...extractUpstreamHeaders(req),
        Cookie: '',
      },
      signal: AbortSignal.timeout(12000),
    });
    const getSetCookie = (meRes.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
    const setCookies = typeof getSetCookie === 'function' ? getSetCookie.call(meRes.headers) : [];
    return extractAnonIdFromCookies(setCookies);
  } catch {
    return '';
  }
}

async function triggerKeyGenerate(req: Request, anonId: string, batchId: string) {
  if (!anonId || !batchId) return;
  await fetch(
    `${UPSTREAM_BASE}/key-generate?anon_id=${encodeURIComponent(anonId)}&batchId=${encodeURIComponent(
      batchId
    )}&redirectTo=%2F`,
    {
      method: 'GET',
      headers: {
        ...extractUpstreamHeaders(req),
        Cookie: `anon_id=${encodeURIComponent(anonId)}`,
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(12000),
    }
  ).catch(() => {});
}

export function createApiApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Normalize Netlify function paths if forwarded directly
  app.use((req, _res, next) => {
    if (req.url.startsWith('/.netlify/functions/api')) {
      const suffix = req.url.slice('/.netlify/functions/api'.length);
      req.url = `/api${suffix.startsWith('/') ? suffix : `/${suffix}`}`;
      req.originalUrl = req.url;
    }
    next();
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Session sync for verified anon_id
  app.post('/api/session/anon-id', (req, res) => {
    const anonId = typeof req.body?.anonId === 'string' ? req.body.anonId.trim() : '';
    if (!anonId) {
      res.status(400).json({ success: false, message: 'Missing anonId' });
      return;
    }
    const cookieAttrs = isHttpsRequest(req)
      ? 'Path=/; Max-Age=2592000; SameSite=None; Secure; Partitioned'
      : 'Path=/; Max-Age=2592000; SameSite=Lax';
    res.setHeader('Set-Cookie', `anon_id=${encodeURIComponent(anonId)}; ${cookieAttrs}`);
    res.setHeader('X-GB-Anon-Id', anonId);
    res.json({ success: true, anonId });
  });

  // Core Study API routes proxied upstream
  app.get('/api/AllBatches', (req, res) => proxyJson(req, res, req.originalUrl));
  app.get('/api/searchBatch', (req, res) => proxyJson(req, res, req.originalUrl));
  app.get('/api/BatchInfo', (req, res) => proxyJson(req, res, req.originalUrl));
  app.get('/api/SubjectInfo', (req, res) => proxyJson(req, res, req.originalUrl, 15000, true));
  app.get('/api/TopicInfo', (req, res) => proxyJson(req, res, req.originalUrl, 15000, true));
  app.post('/api/todays-schedule', (req, res) => proxyJson(req, res, req.originalUrl));
  app.get('/api/Schedule', (req, res) => proxyJson(req, res, req.originalUrl, 20000));
  app.get('/api/GetPdf', (req, res) => proxyJson(req, res, req.originalUrl));
  app.get('/api/AboutMe', (req, res) => proxyJson(req, res, req.originalUrl));
  app.post('/api/enrollBatch', (req, res) => proxyJson(req, res, req.originalUrl));
  app.post('/api/UnenrollBatch', (req, res) => proxyJson(req, res, req.originalUrl));
  app.get('/api/StartTest', (req, res) => proxyJson(req, res, req.originalUrl));

  app.get('/api/get-video-url', async (req, res) => {
    try {
      let anonId = '';
      const customAnon = req.headers['x-gb-anon-id'];
      if (typeof customAnon === 'string' && customAnon.trim()) {
        anonId = customAnon.trim();
      } else {
        const cookieMatch = (req.headers.cookie || '').match(/(?:^|;\s*)anon_id=([^;]+)/);
        if (cookieMatch?.[1]) anonId = decodeURIComponent(cookieMatch[1]);
      }

      const batchId = typeof req.query.batchId === 'string' ? req.query.batchId.trim() : '';

      if (!anonId) {
        anonId = await mintFreshAnonId(req);
        if (anonId && batchId) {
          await triggerKeyGenerate(req, anonId, batchId);
        }
      }

      const buildHeaders = (id: string) => {
        const h = extractUpstreamHeaders(req);
        if (id) h.Cookie = `anon_id=${encodeURIComponent(id)}`;
        for (const k of ['x-player-key', 'x-player-ts', 'x-player-nonce', 'x-player-proof']) {
          const val = req.headers[k];
          if (typeof val === 'string') h[k] = val;
        }
        return h;
      };

      const targetUrl = `${UPSTREAM_BASE}${req.originalUrl}`;
      let upstreamRes = await fetch(targetUrl, {
        method: 'GET',
        headers: buildHeaders(anonId),
        signal: AbortSignal.timeout(25000),
      });

      let bodyText = await upstreamRes.text();

      const shouldRecover = (status: number, text: string): boolean => {
        if (status === 403 || status >= 500) return true;
        try {
          const parsed = JSON.parse(text) as { needsVerification?: boolean; status?: string; success?: boolean };
          if (parsed?.needsVerification) return true;
          if (parsed?.success === false && parsed?.status === 'all_tokens_exhausted') return true;
        } catch {
          // ignore
        }
        return false;
      };

      if (shouldRecover(upstreamRes.status, bodyText) && batchId) {
        if (anonId) {
          await triggerKeyGenerate(req, anonId, batchId);
          upstreamRes = await fetch(targetUrl, {
            method: 'GET',
            headers: buildHeaders(anonId),
            signal: AbortSignal.timeout(25000),
          });
          bodyText = await upstreamRes.text();
        }

        if (shouldRecover(upstreamRes.status, bodyText)) {
          const freshId = await mintFreshAnonId(req);
          if (freshId) {
            anonId = freshId;
            await triggerKeyGenerate(req, anonId, batchId);
            upstreamRes = await fetch(targetUrl, {
              method: 'GET',
              headers: buildHeaders(anonId),
              signal: AbortSignal.timeout(25000),
            });
            bodyText = await upstreamRes.text();
          }
        }
      }

      const returnedAnon = forwardSetCookies(upstreamRes, res, req);
      const activeAnon = returnedAnon || anonId;
      if (activeAnon) {
        res.setHeader('X-GB-Anon-Id', activeAnon);
        if (!returnedAnon) {
          const cookieAttrs = isHttpsRequest(req)
            ? 'Path=/; Max-Age=2592000; SameSite=None; Secure; Partitioned'
            : 'Path=/; Max-Age=2592000; SameSite=Lax';
          res.setHeader('Set-Cookie', `anon_id=${encodeURIComponent(activeAnon)}; ${cookieAttrs}`);
        }
      }

      const contentType = upstreamRes.headers.get('content-type') || 'application/json';
      res.status(upstreamRes.status).setHeader('Content-Type', contentType).send(bodyText);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upstream stream lookup failed';
      res.status(502).json({ success: false, message });
    }
  });

  app.post('/api/drm-keys', (req, res) => proxyJson(req, res, req.originalUrl, 20000));
  app.get('/api/get-otp', (req, res) => proxyJson(req, res, req.originalUrl, 15000));

  app.get('/api/nx/arshya', (req, res) => proxyJson(req, res, req.originalUrl));
  app.get('/api/nx/dpp', (req, res) => proxyJson(req, res, req.originalUrl));
  app.get('/api/nx/test', (req, res) => proxyJson(req, res, req.originalUrl));

  // PDF proxy for inline iframe rendering
  app.get('/api/nx/pdf', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
      res.status(400).send('Invalid PDF URL');
      return;
    }

    try {
      const upstream = await fetch(rawUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
          Referer: 'https://www.pw.live/',
        },
        signal: AbortSignal.timeout(25000),
      });

      if (!upstream.ok) {
        const fallback = await fetch(`${UPSTREAM_BASE}/api/nx/pdf?url=${encodeURIComponent(rawUrl)}`, {
          signal: AbortSignal.timeout(25000),
        });
        if (!fallback.ok) {
          res.status(fallback.status).send('Unable to load PDF');
          return;
        }
        const buf = Buffer.from(await fallback.arrayBuffer());
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'inline; filename="document.pdf"');
        res.send(buf);
        return;
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/pdf');
      res.setHeader('Content-Disposition', 'inline; filename="document.pdf"');
      res.send(buf);
    } catch {
      res.status(502).send('Failed to fetch PDF');
    }
  });

  // Media & Key proxy (/api/pw-proxy/*)
  app.use('/api/pw-proxy', async (req, res) => {
    try {
      const target = `${UPSTREAM_BASE}${req.originalUrl}`;
      const upstream = await fetch(target, {
        method: req.method,
        headers: extractUpstreamHeaders(req),
        signal: AbortSignal.timeout(25000),
      });
      const buf = Buffer.from(await upstream.arrayBuffer());
      const ct = upstream.headers.get('content-type');
      if (ct) res.setHeader('Content-Type', ct);
      res.status(upstream.status).send(buf);
    } catch {
      res.status(502).send('Proxy error');
    }
  });

  // Path-based CDN proxy so relative DASH/HLS segments resolve properly with CORS & Range support
  app.options('/api/cdn-proxy/*', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
    res.status(204).end();
  });

  app.get('/api/cdn-proxy/:proto/*', async (req, res) => {
    const proto = String(req.params.proto || '').toLowerCase();
    const rest = (req.params as Record<string, string>)[0] || '';
    if ((proto !== 'http' && proto !== 'https') || !rest) {
      res.status(400).send('Invalid CDN proxy URL');
      return;
    }

    const host = rest.split('/')[0]?.toLowerCase() || '';
    if (
      !host ||
      host === 'localhost' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host.startsWith('[::1]')
    ) {
      res.status(403).send('Host not allowed');
      return;
    }

    const qIdx = req.originalUrl.indexOf('?');
    const qs = qIdx !== -1 ? req.originalUrl.slice(qIdx) : '';
    const targetUrl = `${proto}://${rest}${qs}`;

    try {
      const headers: Record<string, string> = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      };
      if (typeof req.headers.range === 'string') {
        headers.Range = req.headers.range;
      }
      let upstream = await fetch(targetUrl, { headers, signal: AbortSignal.timeout(25000) });
      if (upstream.status >= 500) {
        await new Promise((r) => setTimeout(r, 250));
        upstream = await fetch(targetUrl, { headers, signal: AbortSignal.timeout(25000) });
      }
      for (const h of ['content-type', 'content-range', 'accept-ranges', 'content-length']) {
        const val = upstream.headers.get(h);
        if (val) res.setHeader(h, val);
      }
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.status(upstream.status).send(buf);
    } catch {
      res.status(502).send('CDN proxy error');
    }
  });

  // Generic media stream proxy to handle CORS on .mpd / .m3u8 / segments if needed
  app.get('/api/stream-proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
      res.status(400).send('Invalid stream URL');
      return;
    }
    try {
      const headers: Record<string, string> = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      };
      if (typeof req.headers.range === 'string') {
        headers.Range = req.headers.range;
      }
      const upstream = await fetch(rawUrl, { headers, signal: AbortSignal.timeout(25000) });
      const ct = upstream.headers.get('content-type');
      if (ct) res.setHeader('Content-Type', ct);
      const cr = upstream.headers.get('content-range');
      if (cr) res.setHeader('Content-Range', cr);
      res.setHeader('Access-Control-Allow-Origin', '*');
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.status(upstream.status).send(buf);
    } catch {
      res.status(502).send('Stream proxy error');
    }
  });

  return app;
}
