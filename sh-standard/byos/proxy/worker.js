/**
 * @file sh-standard/byos/proxy/worker.js
 * @description SH BYOS Google Drive 공개 공유 JSON(#s/gd/{fileId}) 무상태(Stateless) CDN 캐시 중계 Worker.
 *
 * 원칙 (BYOS 철학 준수):
 * - 데이터를 DB/KV/R2에 일절 저장하지 않는다 (오직 Cloudflare Edge HTTP 캐시 60초만 사용).
 * - 유효한 sh-byos/1.0 JSON 봉투(≤ 2MB)만 중계한다.
 * - 브라우저에서 직접 Google Drive alt=media 호출 시 통신사 공유 IP / 새로고침으로 발생하는
 *   CORS 누락 403 HTML(Sorry / Failed to fetch) 문제를 Edge 캐시 + 서버측 uc?export=download 폴백으로 해결한다.
 *
 * 엔드포인트:
 *   GET /gd/{fileId}
 *   GET /health
 *
 * 환경 변수 (wrangler secret / vars):
 *   GDRIVE_API_KEY   : Google Drive API가 허용된 공개 API Key (선택, 없으면 uc?export=download 직접 사용)
 *   ALLOWED_ORIGINS  : 쉼표 구분 허용 Origin 패턴 (기본: https://iseohyun.com,https://*.iseohyun.com,http://localhost:*,http://127.0.0.1:*)
 */

const FILE_ID_RE = /^[A-Za-z0-9_-]{8,128}$/;
const MAX_BYTES = 2 * 1024 * 1024; // 2MB
const CACHE_TTL_SEC = 60;
const STALE_TTL_SEC = 300;
const DEFAULT_ORIGINS = [
  'https://iseohyun.com',
  'https://*.iseohyun.com',
  'http://localhost:*',
  'http://127.0.0.1:*',
];

function matchOrigin(origin, patterns) {
  if (!origin) return false;
  for (const raw of patterns) {
    const p = raw.trim();
    if (!p) continue;
    if (p === '*') return true;
    const re = new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]+') + '$');
    if (re.test(origin)) return true;
  }
  return false;
}

function corsHeaders(origin, allowed) {
  const headers = {
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
  if (allowed && origin) {
    headers['Access-Control-Allow-Origin'] = origin;
  } else {
    headers['Access-Control-Allow-Origin'] = '*';
  }
  return headers;
}

function jsonError(status, message, cors) {
  return new Response(JSON.stringify({ error: message, status }), {
    status,
    headers: {
      ...cors,
      'Content-Type': 'application/json; charset=UTF-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function tryReadByosJson(res) {
  if (!res || !res.ok) return null;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) return null;
  const len = Number(res.headers.get('content-length') || 0);
  if (len > MAX_BYTES) return { tooLarge: true };
  const text = await res.text();
  if (text.length > MAX_BYTES) return { tooLarge: true };
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || parsed.spec !== 'sh-byos/1.0') {
      return { invalidSpec: true };
    }
    return { text };
  } catch {
    return null;
  }
}

async function fetchFromGoogleDrive(fileId, apiKey) {
  let lastStatus = 502;

  // 1) Google Drive API v3 (API Key가 있을 때 우선)
  if (apiKey) {
    try {
      const apiUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(apiUrl, { cf: { cacheTtl: 0 } });
      lastStatus = res.status;
      if (res.status === 404) return { status: 404 };
      const parsed = await tryReadByosJson(res);
      if (parsed) return { status: 200, ...parsed };
    } catch {
      // 폴백으로 진행
    }
  }

  // 2) 서버측 Google Drive 공개 다운로드 엔드포인트 폴백 (브라우저는 CORS로 불가하지만 Worker에서는 가능)
  try {
    const ucUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
    const res = await fetch(ucUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'SH-BYOS-Proxy/1.0',
        'Accept': 'application/json, text/plain;q=0.9, */*;q=0.1',
      },
    });
    if (res.status === 404) return { status: 404 };
    const parsed = await tryReadByosJson(res);
    if (parsed) return { status: 200, ...parsed };
    if (res.status >= 400) lastStatus = res.status;
  } catch {
    // 무시
  }

  return { status: lastStatus };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const patterns = env.ALLOWED_ORIGINS
      ? String(env.ALLOWED_ORIGINS).split(',')
      : DEFAULT_ORIGINS;
    const allowed = !origin || matchOrigin(origin, patterns);
    const cors = corsHeaders(origin, allowed);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return jsonError(405, 'Method Not Allowed', cors);
    }
    if (!allowed) {
      return jsonError(403, 'Origin not allowed', cors);
    }

    if (url.pathname === '/health' || url.pathname === '/') {
      return new Response(JSON.stringify({ ok: true, service: 'sh-byos-proxy', spec: 'sh-byos/1.0' }), {
        status: 200,
        headers: { ...cors, 'Content-Type': 'application/json; charset=UTF-8', 'Cache-Control': 'no-store' },
      });
    }

    const match = url.pathname.match(/^\/gd\/([A-Za-z0-9_-]{8,128})$/);
    if (!match || !FILE_ID_RE.test(match[1])) {
      return jsonError(400, 'Invalid Google Drive fileId', cors);
    }
    const fileId = match[1];

    // Edge HTTP 캐시 조회 (동일 파일 반복 새로고침 시 Google 요청 0회)
    const cache = caches.default;
    const cacheKey = new Request(`https://sh-byos-cache.internal/gd/${fileId}`, { method: 'GET' });
    const cached = await cache.match(cacheKey);
    if (cached) {
      const hitHeaders = new Headers(cached.headers);
      for (const [k, v] of Object.entries(cors)) hitHeaders.set(k, v);
      hitHeaders.set('X-BYOS-Cache', 'HIT');
      return new Response(request.method === 'HEAD' ? null : cached.body, {
        status: cached.status,
        headers: hitHeaders,
      });
    }

    const result = await fetchFromGoogleDrive(fileId, env.GDRIVE_API_KEY);
    if (result.tooLarge) return jsonError(413, 'BYOS JSON exceeds 2MB limit', cors);
    if (result.invalidSpec) return jsonError(422, 'Target file is not a valid sh-byos/1.0 JSON envelope', cors);
    if (result.status === 404) return jsonError(404, 'Google Drive shared file not found or not public', cors);
    if (!result.text) {
      return jsonError(result.status >= 400 ? result.status : 502, 'Failed to fetch Google Drive shared file', cors);
    }

    const bodyHeaders = {
      ...cors,
      'Content-Type': 'application/json; charset=UTF-8',
      'Cache-Control': `public, max-age=${CACHE_TTL_SEC}, stale-while-revalidate=${STALE_TTL_SEC}`,
      'X-BYOS-Cache': 'MISS',
    };
    const response = new Response(result.text, { status: 200, headers: bodyHeaders });
    ctx.waitUntil(cache.put(cacheKey, response.clone()));

    return request.method === 'HEAD'
      ? new Response(null, { status: 200, headers: bodyHeaders })
      : response;
  },
};
