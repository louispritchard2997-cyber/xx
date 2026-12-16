import 'dotenv/config';
import express, {type Request, type Response} from 'express';
import fs from 'fs';
import net from 'net';
import path from 'path';
import {fileURLToPath} from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const STREMIO_API_BASE = 'https://api.strem.io/api';
const STREMIO_LINK_BASE = 'https://link.stremio.com/api/v2';
const COOKIE_NAME = 'stremio_auth';

interface StremioUser {
  _id?: string;
  email?: string;
  fullname?: string;
  avatar?: string;
  dateRegistered?: string;
}

interface AddonDescriptor {
  transportUrl: string;
  flags?: {
    official?: boolean;
    protected?: boolean;
  };
  manifest?: {
    id?: string;
    name?: string;
    version?: string;
    description?: string;
    types?: string[];
    resources?: unknown[];
    catalogs?: Array<{
      type: string;
      id: string;
      name?: string;
      extra?: Array<{name: string; options?: string[]}>;
    }>;
  };
}

interface NormalizedMovie {
  id: string;
  title: string;
  year: number;
  runtimeMinutes?: number;
  genres: string[];
  rating?: number;
  overview: string;
  poster?: string;
  backdrop?: string;
  source: 'library' | 'addon';
  sourceLabel: string;
  inStremioLibrary: boolean;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function getAuthKeyFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.length >= 8 && token.length <= 512) {
      return token;
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[COOKIE_NAME];
  if (cookieToken && cookieToken.length >= 8 && cookieToken.length <= 512) {
    return cookieToken;
  }
  return null;
}

function isSecureRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

function setSessionCookie(req: Request, res: Response, authKey: string): void {
  const encoded = encodeURIComponent(authKey);
  const secure = isSecureRequest(req);
  const parts = [
    `${COOKIE_NAME}=${encoded}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${60 * 60 * 24 * 30}`,
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const secure = isSecureRequest(req);
  const parts = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function verifySameOriginOrHeader(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    return true;
  }
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (!origin || !host) return true;
  try {
    const originHost = new URL(origin).host;
    const expectedHost = Array.isArray(host) ? host[0] : host.split(',')[0].trim();
    return originHost === expectedHost;
  } catch {
    return false;
  }
}

function sanitizeUser(user: StremioUser | undefined | null): StremioUser {
  if (!user || typeof user !== 'object') return {};
  return {
    _id: typeof user._id === 'string' ? user._id : undefined,
    email: typeof user.email === 'string' ? user.email : undefined,
    fullname: typeof user.fullname === 'string' ? user.fullname : undefined,
    avatar:
      typeof user.avatar === 'string' && /^https?:\/\//i.test(user.avatar)
        ? user.avatar
        : undefined,
    dateRegistered:
      typeof user.dateRegistered === 'string' ? user.dateRegistered : undefined,
  };
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.localhost')
  ) {
    return true;
  }

  const ipType = net.isIP(lower);
  if (ipType === 4) {
    const octets = lower.split('.').map(Number);
    const [a, b] = octets;
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  } else if (ipType === 6) {
    if (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd')
    ) {
      return true;
    }
  }
  return false;
}

function normalizeStremioAddonUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (/^stremio:\/\//i.test(trimmed)) {
    return trimmed.replace(/^stremio:\/\//i, 'https://');
  }
  return trimmed;
}

function validateSafeAddonBaseUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(normalizeStremioAddonUrl(rawUrl));
    if (parsed.protocol !== 'https:') return null;
    if (isPrivateOrBlockedHost(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function buildAddonResourceUrl(manifestUrl: URL, resourcePath: string): string {
  const basePath = manifestUrl.pathname.replace(/\/manifest\.json$/i, '').replace(/\/$/, '');
  const cleanResource = resourcePath.startsWith('/') ? resourcePath : `/${resourcePath}`;
  return `${manifestUrl.origin}${basePath}${cleanResource}${manifestUrl.search}`;
}

async function callStremioApi<T = unknown>(
  endpoint: string,
  payload: Record<string, unknown>
): Promise<{ok: boolean; data?: T; error?: string}> {
  try {
    const response = await fetch(`${STREMIO_API_BASE}/${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
    const json = (await response.json()) as {
      result?: T;
      error?: {message?: string; code?: number} | string;
    };

    if (!response.ok || json.error) {
      const msg =
        typeof json.error === 'string'
          ? json.error
          : json.error?.message || `Stremio API error (${response.status})`;
      return {ok: false, error: msg};
    }

    return {ok: true, data: json.result};
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to reach Stremio servers';
    return {ok: false, error: message};
  }
}

function normalizeMetaItem(
  raw: Record<string, unknown>,
  source: 'library' | 'addon',
  sourceLabel: string
): NormalizedMovie | null {
  const id = typeof raw.id === 'string' ? raw.id : typeof raw._id === 'string' ? raw._id : '';
  const title = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!id || !title) return null;

  const releaseStr =
    typeof raw.releaseInfo === 'string'
      ? raw.releaseInfo
      : typeof raw.year === 'number'
        ? String(raw.year)
        : '';
  const yearMatch = releaseStr.match(/\b(19|20)\d{2}\b/);
  const year = yearMatch ? Number(yearMatch[0]) : 2024;

  const genres = Array.isArray(raw.genres)
    ? raw.genres.filter((g): g is string => typeof g === 'string' && g.trim().length > 0).slice(0, 4)
    : ['Drama'];

  const rawRating =
    typeof raw.imdbRating === 'string' || typeof raw.imdbRating === 'number'
      ? Number(raw.imdbRating)
      : undefined;
  const rating =
    rawRating && Number.isFinite(rawRating) && rawRating > 0 && rawRating <= 10
      ? Math.round(rawRating * 10) / 10
      : undefined;

  let runtimeMinutes: number | undefined;
  if (typeof raw.runtime === 'string') {
    const rtMatch = raw.runtime.match(/\d+/);
    if (rtMatch) runtimeMinutes = Number(rtMatch[0]);
  } else if (typeof raw.runtime === 'number' && raw.runtime > 0) {
    runtimeMinutes = raw.runtime;
  }

  const poster =
    typeof raw.poster === 'string' && /^https?:\/\//i.test(raw.poster)
      ? raw.poster
      : undefined;
  const backdrop =
    typeof raw.background === 'string' && /^https?:\/\//i.test(raw.background)
      ? raw.background
      : undefined;
  const logo =
    typeof raw.logo === 'string' && /^https?:\/\//i.test(raw.logo)
      ? raw.logo
      : undefined;

  const overview =
    typeof raw.description === 'string' && raw.description.trim().length > 0
      ? raw.description.trim()
      : 'Available in live Stremio movie catalogs.';

  const cast = Array.isArray(raw.cast)
    ? raw.cast.filter((c): c is string => typeof c === 'string').slice(0, 6)
    : undefined;
  const director = Array.isArray(raw.director)
    ? raw.director.filter((d): d is string => typeof d === 'string').slice(0, 3)
    : undefined;

  return {
    id,
    title,
    year,
    runtimeMinutes,
    genres: genres.length > 0 ? genres : ['Drama'],
    rating,
    overview,
    poster,
    backdrop,
    ...(logo ? {logo} : {}),
    ...(cast && cast.length > 0 ? {cast} : {}),
    ...(director && director.length > 0 ? {director} : {}),
    source,
    sourceLabel,
    inStremioLibrary: source === 'library',
  } as NormalizedMovie;
}

const CINEMETA_BASE = 'https://v3-cinemeta.strem.io';
const PUBLIC_CATALOG_DEFS = [
  {id: 'trending', title: 'Trending Now', path: '/catalog/movie/top.json'},
  {id: 'top-rated', title: 'Top Rated on IMDb', path: '/catalog/movie/imdbRating.json'},
  {id: 'recent', title: 'New & Recent Releases', path: '/catalog/movie/year/genre=2025.json'},
  {id: 'action', title: 'Action & Adventure', path: '/catalog/movie/top/genre=Action.json'},
  {id: 'scifi', title: 'Sci-Fi & Futures', path: '/catalog/movie/top/genre=Sci-Fi.json'},
  {id: 'thriller', title: 'Suspense & Thrillers', path: '/catalog/movie/top/genre=Thriller.json'},
  {id: 'comedy', title: 'Comedy Picks', path: '/catalog/movie/top/genre=Comedy.json'},
  {id: 'mystery', title: 'Mystery & Crime', path: '/catalog/movie/top/genre=Mystery.json'},
  {id: 'animation', title: 'Animation', path: '/catalog/movie/top/genre=Animation.json'},
];

let cachedPublicCatalogs: {
  expiresAt: number;
  rows: Array<{id: string; title: string; movies: NormalizedMovie[]}>;
} | null = null;

async function fetchCinemetaCatalog(
  catalogPath: string,
  sourceLabel: string,
  limit = 24
): Promise<NormalizedMovie[]> {
  const resp = await fetch(`${CINEMETA_BASE}${catalogPath}`, {
    headers: {Accept: 'application/json'},
    signal: AbortSignal.timeout(6500),
  });
  if (!resp.ok) return [];
  const data = (await resp.json()) as {metas?: Array<Record<string, unknown>>};
  const metas = Array.isArray(data.metas) ? data.metas.slice(0, limit) : [];
  return metas
    .map((m) => normalizeMetaItem(m, 'addon', sourceLabel))
    .filter((m): m is NormalizedMovie => m !== null);
}

function extractAddonsArray(raw: unknown): AddonDescriptor[] {
  if (Array.isArray(raw)) {
    return raw.filter((item): item is AddonDescriptor => Boolean(item && typeof item === 'object'));
  }
  if (raw && typeof raw === 'object') {
    const maybeAddons = (raw as {addons?: unknown}).addons;
    if (Array.isArray(maybeAddons)) {
      return maybeAddons.filter(
        (item): item is AddonDescriptor => Boolean(item && typeof item === 'object')
      );
    }
  }
  return [];
}

function addonSupportsMovieStreams(addon: AddonDescriptor): boolean {
  const resources = addon.manifest?.resources;
  if (!Array.isArray(resources)) return false;
  return resources.some((r) => {
    if (r === 'stream') {
      const types = addon.manifest?.types;
      return !Array.isArray(types) || types.length === 0 || types.includes('movie');
    }
    if (r && typeof r === 'object') {
      const obj = r as {name?: string; types?: string[]};
      if (obj.name === 'stream') {
        if (Array.isArray(obj.types) && obj.types.length > 0) {
          return obj.types.includes('movie');
        }
        const types = addon.manifest?.types;
        return !Array.isArray(types) || types.length === 0 || types.includes('movie');
      }
    }
    return false;
  });
}

function addonSupportsMovieCatalogs(addon: AddonDescriptor): boolean {
  return Boolean(addon.manifest?.catalogs?.some((c) => c.type === 'movie'));
}

let cachedPluginDirectory: {
  expiresAt: number;
  plugins: Array<{
    id: string;
    name: string;
    description: string;
    version: string;
    logo?: string;
    manifestUrl: string;
    hasStreams: boolean;
    hasMovieCatalog: boolean;
    configurable: boolean;
    category: 'official' | 'community';
  }>;
} | null = null;

function extractQualityLabel(text: string): string | undefined {
  const match = text.match(/\b(2160p|4K|1080p|720p|480p|HDR|DV|BluRay|WEB-?DL)\b/i);
  return match ? match[0].toUpperCase() : undefined;
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({limit: '100kb'}));

  app.post('/api/stremio/login', async (req: Request, res: Response) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({error: 'Invalid request origin'});
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password || email.length > 256 || password.length > 512) {
      res.status(400).json({error: 'Please enter both your Stremio email and password.'});
      return;
    }

    const result = await callStremioApi<{authKey?: string; user?: StremioUser}>('login', {
      type: 'Auth',
      email,
      password,
      facebook: false,
    });

    if (!result.ok || !result.data?.authKey) {
      res.status(401).json({
        error: result.error || 'Invalid Stremio email or password.',
      });
      return;
    }

    setSessionCookie(req, res, result.data.authKey);
    res.json({
      authenticated: true,
      authKey: result.data.authKey,
      user: sanitizeUser(result.data.user),
    });
  });

  app.get('/api/stremio/link/create', async (_req: Request, res: Response) => {
    try {
      const response = await fetch(`${STREMIO_LINK_BASE}/create?type=Create`, {
        method: 'GET',
        headers: {Accept: 'application/json'},
        signal: AbortSignal.timeout(7000),
      });
      const json = (await response.json()) as {
        result?: {code?: string; link?: string};
        code?: string;
        link?: string;
        error?: {message?: string};
      };

      const data = json.result ?? json;
      const code = typeof data.code === 'string' ? data.code : '';
      if (!response.ok || !code) {
        res.status(502).json({
          error: json.error?.message || 'Could not generate Stremio link code.',
        });
        return;
      }

      const link =
        typeof data.link === 'string' && data.link.startsWith('https://link.stremio.com')
          ? data.link
          : `https://link.stremio.com/?code=${encodeURIComponent(code)}`;

      res.json({code, link});
    } catch {
      res.status(502).json({error: 'Unable to reach Stremio QR linking service.'});
    }
  });

  app.get('/api/stremio/link/read', async (req: Request, res: Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    if (!/^[A-Za-z0-9]{4,16}$/.test(code)) {
      res.status(400).json({error: 'Invalid link code format.'});
      return;
    }

    try {
      const url = `${STREMIO_LINK_BASE}/read?type=Read&code=${encodeURIComponent(code)}`;
      const response = await fetch(url, {
        method: 'GET',
        headers: {Accept: 'application/json'},
        signal: AbortSignal.timeout(6000),
      });
      const json = (await response.json()) as {
        result?: {success?: boolean; authKey?: string; user?: StremioUser};
        authKey?: string;
        user?: StremioUser;
      };

      const data = json.result ?? json;
      if (data && typeof data.authKey === 'string' && data.authKey.length > 0) {
        let user = sanitizeUser(data.user);
        if (!user.email) {
          const userRes = await callStremioApi<StremioUser>('getUser', {
            type: 'GetUser',
            authKey: data.authKey,
          });
          if (userRes.ok && userRes.data) {
            user = sanitizeUser(userRes.data);
          }
        }
        setSessionCookie(req, res, data.authKey);
        res.json({
          linked: true,
          authKey: data.authKey,
          user,
        });
        return;
      }

      res.json({linked: false});
    } catch {
      res.json({linked: false});
    }
  });

  app.get('/api/stremio/session', async (req: Request, res: Response) => {
    const authKey = getAuthKeyFromRequest(req);
    if (!authKey) {
      res.json({authenticated: false});
      return;
    }

    const userRes = await callStremioApi<StremioUser>('getUser', {
      type: 'GetUser',
      authKey,
    });

    if (!userRes.ok || !userRes.data) {
      clearSessionCookie(req, res);
      res.json({authenticated: false});
      return;
    }

    res.json({
      authenticated: true,
      user: sanitizeUser(userRes.data),
    });
  });

  app.post('/api/stremio/logout', async (req: Request, res: Response) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({error: 'Invalid request origin'});
      return;
    }

    const authKey = getAuthKeyFromRequest(req);
    if (authKey) {
      await callStremioApi('logout', {
        type: 'Logout',
        authKey,
      });
    }
    clearSessionCookie(req, res);
    res.json({ok: true});
  });

  app.get('/api/stremio/public-catalogs', async (_req: Request, res: Response) => {
    if (cachedPublicCatalogs && Date.now() < cachedPublicCatalogs.expiresAt) {
      res.json({rows: cachedPublicCatalogs.rows});
      return;
    }

    const settled = await Promise.allSettled(
      PUBLIC_CATALOG_DEFS.map(async (def) => ({
        id: def.id,
        title: def.title,
        movies: await fetchCinemetaCatalog(def.path, 'Cinemeta', 24),
      }))
    );

    const rows = settled
      .filter(
        (
          r
        ): r is PromiseFulfilledResult<{
          id: string;
          title: string;
          movies: NormalizedMovie[];
        }> => r.status === 'fulfilled' && r.value.movies.length > 0
      )
      .map((r) => r.value);

    if (rows.length > 0) {
      cachedPublicCatalogs = {
        expiresAt: Date.now() + 5 * 60 * 1000,
        rows,
      };
    }

    res.json({rows});
  });

  app.get('/api/stremio/public-search', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const genre =
      typeof req.query.genre === 'string' ? req.query.genre.trim().slice(0, 40) : '';

    try {
      let catalogPath = '/catalog/movie/top.json';
      if (q) {
        catalogPath = `/catalog/movie/top/search=${encodeURIComponent(q)}.json`;
      } else if (genre && /^[A-Za-z0-9 -]+$/.test(genre) && genre !== 'All') {
        catalogPath = `/catalog/movie/top/genre=${encodeURIComponent(genre)}.json`;
      }

      const movies = await fetchCinemetaCatalog(catalogPath, 'Cinemeta', 40);
      res.json({movies});
    } catch {
      res.status(502).json({error: 'Unable to search live movie catalog.'});
    }
  });

  app.get('/api/stremio/meta/:id', async (req: Request, res: Response) => {
    const rawId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!/^[A-Za-z0-9:_-]{2,64}$/.test(rawId)) {
      res.status(400).json({error: 'Invalid movie identifier.'});
      return;
    }

    try {
      const resp = await fetch(
        `${CINEMETA_BASE}/meta/movie/${encodeURIComponent(rawId)}.json`,
        {
          headers: {Accept: 'application/json'},
          signal: AbortSignal.timeout(6000),
        }
      );
      if (!resp.ok) {
        res.status(404).json({error: 'Movie metadata not found.'});
        return;
      }
      const json = (await resp.json()) as {meta?: Record<string, unknown>};
      if (!json.meta) {
        res.status(404).json({error: 'Movie metadata not found.'});
        return;
      }
      const normalized = normalizeMetaItem(json.meta, 'addon', 'Cinemeta');
      const trailerStreams = Array.isArray(json.meta.trailerStreams)
        ? (json.meta.trailerStreams as Array<{title?: string; ytId?: string}>)
            .filter((t) => typeof t.ytId === 'string' && /^[A-Za-z0-9_-]{6,20}$/.test(t.ytId))
            .slice(0, 4)
        : [];
      res.json({
        movie: normalized,
        awards: typeof json.meta.awards === 'string' ? json.meta.awards : undefined,
        trailerStreams,
      });
    } catch {
      res.status(502).json({error: 'Unable to fetch movie metadata.'});
    }
  });

  app.get('/api/stremio/plugin-directory', async (_req: Request, res: Response) => {
    if (cachedPluginDirectory && Date.now() < cachedPluginDirectory.expiresAt) {
      res.json({plugins: cachedPluginDirectory.plugins});
      return;
    }

    try {
      const [officialRes, communityRes] = await Promise.allSettled([
        fetch(`${CINEMETA_BASE}/addon_catalog/movie/official.json`, {
          headers: {Accept: 'application/json'},
          signal: AbortSignal.timeout(6000),
        }).then((r) => (r.ok ? r.json() : {addons: []})),
        fetch(`${CINEMETA_BASE}/addon_catalog/movie/community.json`, {
          headers: {Accept: 'application/json'},
          signal: AbortSignal.timeout(6000),
        }).then((r) => (r.ok ? r.json() : {addons: []})),
      ]);

      const plugins: Array<{
        id: string;
        name: string;
        description: string;
        version: string;
        logo?: string;
        manifestUrl: string;
        hasStreams: boolean;
        hasMovieCatalog: boolean;
        configurable: boolean;
        category: 'official' | 'community';
      }> = [];
      const seenUrl = new Set<string>();

      const processList = (
        addonsRaw: unknown,
        category: 'official' | 'community'
      ) => {
        if (!Array.isArray(addonsRaw)) return;
        for (const entry of addonsRaw as Array<AddonDescriptor & {manifest?: Record<string, unknown>}>) {
          const safeUrl = validateSafeAddonBaseUrl(entry.transportUrl || '');
          if (!safeUrl || !safeUrl.pathname.endsWith('/manifest.json')) continue;
          if (seenUrl.has(safeUrl.href)) continue;

          const hasStreams = addonSupportsMovieStreams(entry);
          const hasMovieCatalog = addonSupportsMovieCatalogs(entry);
          if (!hasStreams && !hasMovieCatalog) continue;

          seenUrl.add(safeUrl.href);
          const manifest = entry.manifest as Record<string, unknown> | undefined;
          const behaviorHints = manifest?.behaviorHints as
            | {configurable?: boolean}
            | undefined;
          const logo =
            typeof manifest?.logo === 'string' && /^https?:\/\//i.test(manifest.logo)
              ? manifest.logo
              : undefined;

          plugins.push({
            id: (typeof manifest?.id === 'string' && manifest.id) || safeUrl.href,
            name: (typeof manifest?.name === 'string' && manifest.name) || safeUrl.hostname,
            description:
              typeof manifest?.description === 'string'
                ? manifest.description.slice(0, 180)
                : 'Stremio movie plugin',
            version: typeof manifest?.version === 'string' ? manifest.version : '',
            logo,
            manifestUrl: safeUrl.href,
            hasStreams,
            hasMovieCatalog,
            configurable: Boolean(behaviorHints?.configurable),
            category,
          });
          if (plugins.length >= 60) break;
        }
      };

      if (officialRes.status === 'fulfilled') {
        processList((officialRes.value as {addons?: unknown}).addons, 'official');
      }
      if (communityRes.status === 'fulfilled') {
        processList((communityRes.value as {addons?: unknown}).addons, 'community');
      }

      if (plugins.length > 0) {
        cachedPluginDirectory = {
          expiresAt: Date.now() + 5 * 60 * 1000,
          plugins,
        };
      }

      res.json({plugins});
    } catch {
      res.status(502).json({error: 'Unable to reach Stremio plugin directory.'});
    }
  });

  app.post('/api/stremio/inspect-plugin', async (req: Request, res: Response) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({error: 'Invalid request origin'});
      return;
    }

    const rawUrl =
      typeof req.body?.manifestUrl === 'string' ? req.body.manifestUrl.trim() : '';
    const safeUrl = validateSafeAddonBaseUrl(rawUrl);
    if (!safeUrl || !safeUrl.pathname.endsWith('/manifest.json')) {
      res.status(400).json({
        error: 'Enter a valid HTTPS or stremio:// plugin URL ending in /manifest.json.',
      });
      return;
    }

    try {
      const resp = await fetch(safeUrl.href, {
        headers: {Accept: 'application/json'},
        signal: AbortSignal.timeout(5500),
      });
      if (!resp.ok) {
        res.status(502).json({error: `Plugin manifest returned HTTP ${resp.status}.`});
        return;
      }
      const manifest = (await resp.json()) as AddonDescriptor['manifest'] & {
        logo?: string;
      };
      if (!manifest || typeof manifest !== 'object' || !manifest.name) {
        res.status(400).json({error: 'Invalid Stremio plugin manifest JSON.'});
        return;
      }

      const descriptor: AddonDescriptor = {
        transportUrl: safeUrl.href,
        manifest,
      };
      res.json({
        plugin: {
          id: manifest.id || safeUrl.href,
          name: manifest.name,
          description: manifest.description || '',
          version: manifest.version || '',
          logo:
            typeof manifest.logo === 'string' && /^https?:\/\//i.test(manifest.logo)
              ? manifest.logo
              : undefined,
          manifestUrl: safeUrl.href,
          hasStreams: addonSupportsMovieStreams(descriptor),
          hasMovieCatalog: addonSupportsMovieCatalogs(descriptor),
        },
      });
    } catch {
      res.status(502).json({error: 'Could not reach the Stremio plugin manifest URL.'});
    }
  });

  app.post('/api/stremio/streams', async (req: Request, res: Response) => {
    const movieId = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
    if (!/^[A-Za-z0-9:_-]{2,64}$/.test(movieId)) {
      res.status(400).json({error: 'Invalid movie identifier.'});
      return;
    }

    const customServersRaw = Array.isArray(req.body?.customServers)
      ? (req.body.customServers as Array<{name?: unknown; manifestUrl?: unknown}>).slice(0, 50)
      : [];

    const streamAddons: Array<{
      id: string;
      name: string;
      manifestUrl: URL;
      sourceOrigin: 'account' | 'custom';
    }> = [];
    const seenBase = new Set<string>();

    const authKey = getAuthKeyFromRequest(req);
    if (authKey) {
      const addonsRes = await callStremioApi<unknown>('addonCollectionGet', {
        type: 'AddonCollectionGet',
        authKey,
        update: true,
      });
      const addons = extractAddonsArray(addonsRes.data);
      for (const addon of addons) {
        const safeUrl = validateSafeAddonBaseUrl(addon.transportUrl);
        if (!safeUrl) continue;

        let supportsStreams = addonSupportsMovieStreams(addon);
        let resolvedName = addon.manifest?.name || safeUrl.hostname;
        let resolvedId = addon.manifest?.id || safeUrl.href;

        // Some Stremio accounts store minimal descriptors without resources; inspect live manifest
        if (!addon.manifest || !Array.isArray(addon.manifest.resources)) {
          try {
            const mResp = await fetch(safeUrl.href, {
              headers: {Accept: 'application/json'},
              signal: AbortSignal.timeout(3500),
            });
            if (mResp.ok) {
              const liveManifest = (await mResp.json()) as AddonDescriptor['manifest'];
              supportsStreams = addonSupportsMovieStreams({
                transportUrl: safeUrl.href,
                manifest: liveManifest,
              });
              if (liveManifest?.name) resolvedName = liveManifest.name;
              if (liveManifest?.id) resolvedId = liveManifest.id;
            }
          } catch {
            // Skip unreachable manifest
          }
        }

        if (!supportsStreams) continue;
        const dedupKey = `${safeUrl.origin}${safeUrl.pathname}${safeUrl.search}`;
        if (seenBase.has(dedupKey)) continue;
        seenBase.add(dedupKey);
        streamAddons.push({
          id: resolvedId,
          name: resolvedName,
          manifestUrl: safeUrl,
          sourceOrigin: 'account',
        });
        if (streamAddons.length >= 50) break;
      }
    }

    for (const cs of customServersRaw) {
      if (typeof cs.manifestUrl !== 'string') continue;
      const safeUrl = validateSafeAddonBaseUrl(cs.manifestUrl);
      if (!safeUrl || !safeUrl.pathname.endsWith('/manifest.json')) continue;
      const dedupKey = `${safeUrl.origin}${safeUrl.pathname}${safeUrl.search}`;
      if (seenBase.has(dedupKey)) continue;
      seenBase.add(dedupKey);
      streamAddons.push({
        id: `plugin-${dedupKey}`,
        name:
          typeof cs.name === 'string' && cs.name.trim()
            ? cs.name.trim().slice(0, 40)
            : safeUrl.hostname,
        manifestUrl: safeUrl,
        sourceOrigin: 'custom',
      });
    }

    const [addonStreamsResults, metaResult] = await Promise.all([
      Promise.allSettled(
        streamAddons.map(async (srv) => {
          const streamUrl = buildAddonResourceUrl(
            srv.manifestUrl,
            `/stream/movie/${encodeURIComponent(movieId)}.json`
          );
          if (!validateSafeAddonBaseUrl(streamUrl)) return null;
          const resp = await fetch(streamUrl, {
            headers: {Accept: 'application/json'},
            signal: AbortSignal.timeout(6000),
          });
          if (!resp.ok) {
            return {
              serverId: srv.id,
              serverName: srv.name,
              kind: 'addon' as const,
              sourceOrigin: srv.sourceOrigin,
              streams: [],
              error: `Plugin server returned HTTP ${resp.status}`,
            };
          }
          const json = (await resp.json()) as {
            streams?: Array<Record<string, unknown>>;
          };
          const rawStreams = Array.isArray(json.streams) ? json.streams.slice(0, 150) : [];
          const normalized = rawStreams
            .map((s, idx) => {
              const name = typeof s.name === 'string' ? s.name.trim() : srv.name;
              const titleText =
                typeof s.title === 'string'
                  ? s.title.trim()
                  : typeof s.description === 'string'
                    ? s.description.trim()
                    : name;
              const directUrl =
                typeof s.url === 'string' && /^https?:\/\//i.test(s.url)
                  ? s.url
                  : undefined;
              const ytId =
                typeof s.ytId === 'string' && /^[A-Za-z0-9_-]{6,20}$/.test(s.ytId)
                  ? s.ytId
                  : undefined;
              const infoHash =
                typeof s.infoHash === 'string' && /^[A-Fa-f0-9]{32,64}$/.test(s.infoHash)
                  ? s.infoHash.toLowerCase()
                  : undefined;
              const externalUrl =
                typeof s.externalUrl === 'string' && /^https?:\/\//i.test(s.externalUrl)
                  ? s.externalUrl
                  : undefined;
              const fileIdx =
                typeof s.fileIdx === 'number' && Number.isInteger(s.fileIdx)
                  ? s.fileIdx
                  : undefined;

              const kind = directUrl
                ? 'direct'
                : ytId
                  ? 'youtube'
                  : infoHash
                    ? 'torrent'
                    : externalUrl
                      ? 'external'
                      : null;
              if (!kind) return null;

              return {
                id: `${srv.id}-${idx}`,
                serverId: srv.id,
                serverName: srv.name,
                label: name,
                detail: titleText.replace(/\n+/g, ' · '),
                quality: extractQualityLabel(`${name} ${titleText}`),
                kind,
                url: directUrl || externalUrl,
                ytId,
                infoHash,
                fileIdx,
              };
            })
            .filter((x): x is NonNullable<typeof x> => x !== null);

          return {
            serverId: srv.id,
            serverName: srv.name,
            kind: 'addon' as const,
            sourceOrigin: srv.sourceOrigin,
            streams: normalized,
          };
        })
      ),
      fetch(`${CINEMETA_BASE}/meta/movie/${encodeURIComponent(movieId)}.json`, {
        headers: {Accept: 'application/json'},
        signal: AbortSignal.timeout(5000),
      })
        .then((r) => (r.ok ? (r.json() as Promise<{meta?: Record<string, unknown>}>) : null))
        .catch(() => null),
    ]);

    const servers: Array<{
      serverId: string;
      serverName: string;
      kind: 'addon' | 'trailer';
      sourceOrigin: 'account' | 'custom' | 'trailer';
      streams: Array<Record<string, unknown>>;
      error?: string;
    }> = [];

    for (const r of addonStreamsResults) {
      if (r.status === 'fulfilled' && r.value) {
        servers.push(r.value);
      }
    }

    const trailersRaw = Array.isArray(metaResult?.meta?.trailerStreams)
      ? (metaResult!.meta!.trailerStreams as Array<{title?: string; ytId?: string}>)
      : [];
    const trailerStreams = trailersRaw
      .filter((t) => typeof t.ytId === 'string' && /^[A-Za-z0-9_-]{6,20}$/.test(t.ytId))
      .slice(0, 4)
      .map((t, idx) => ({
        id: `cinemeta-trailer-${idx}`,
        serverId: 'cinemeta-trailers',
        serverName: 'Cinemeta Trailers',
        label: idx === 0 ? 'Official Trailer' : `Trailer ${idx + 1}`,
        detail: `${t.title || 'Movie'} · HD Embed`,
        quality: 'HD',
        kind: 'youtube',
        ytId: t.ytId,
      }));

    servers.push({
      serverId: 'cinemeta-trailers',
      serverName: 'Cinemeta Trailers',
      kind: 'trailer',
      sourceOrigin: 'trailer',
      streams: trailerStreams,
    });

    res.json({servers});
  });

  app.get('/api/stremio/account-data', async (req: Request, res: Response) => {
    const authKey = getAuthKeyFromRequest(req);
    if (!authKey) {
      res.status(401).json({error: 'Not signed in to Stremio.'});
      return;
    }

    const [addonsRes, libraryRes] = await Promise.all([
      callStremioApi<unknown>('addonCollectionGet', {
        type: 'AddonCollectionGet',
        authKey,
        update: true,
      }),
      callStremioApi<Array<Record<string, unknown>>>('datastoreGet', {
        type: 'DatastoreGet',
        authKey,
        collection: 'libraryItem',
        ids: [],
        all: true,
      }),
    ]);

    const rawAddons = extractAddonsArray(addonsRes.data);
    const addons = await Promise.all(
      rawAddons.map(async (addon) => {
        const safeUrl = validateSafeAddonBaseUrl(addon.transportUrl);
        if (
          safeUrl &&
          (!addon.manifest || !Array.isArray(addon.manifest.resources))
        ) {
          try {
            const mResp = await fetch(safeUrl.href, {
              headers: {Accept: 'application/json'},
              signal: AbortSignal.timeout(3000),
            });
            if (mResp.ok) {
              const liveManifest = (await mResp.json()) as AddonDescriptor['manifest'];
              return {
                ...addon,
                manifest: liveManifest || addon.manifest,
              };
            }
          } catch {
            // Keep cached descriptor
          }
        }
        return addon;
      })
    );

    const libraryRaw = Array.isArray(libraryRes.data) ? libraryRes.data : [];

    const libraryMovies: NormalizedMovie[] = [];
    for (const item of libraryRaw) {
      if (item.type !== 'movie' || item.removed === true) continue;
      const normalized = normalizeMetaItem(item, 'library', 'Stremio Library');
      if (normalized) libraryMovies.push(normalized);
      if (libraryMovies.length >= 60) break;
    }

    const movieCatalogDescriptors: Array<{
      id: string;
      addonName: string;
      catalogName: string;
      catalogUrl: string;
    }> = [];

    for (const addon of addons) {
      const safeUrl = validateSafeAddonBaseUrl(addon.transportUrl);
      if (!safeUrl) continue;
      const addonName = addon.manifest?.name || safeUrl.hostname;
      if (
        addon.manifest?.id === 'com.linvo.cinemeta' ||
        addon.manifest?.id === 'org.stremio.cinemeta'
      ) {
        continue;
      }
      const catalogs = Array.isArray(addon.manifest?.catalogs)
        ? addon.manifest.catalogs
        : [];
      for (const cat of catalogs) {
        if (cat.type !== 'movie' || typeof cat.id !== 'string') continue;
        const requiresSearch = Array.isArray(cat.extra)
          ? cat.extra.some(
              (ex) => ex.name === 'search' && (ex as {isRequired?: boolean}).isRequired
            )
          : false;
        if (requiresSearch) continue;

        const catalogUrl = buildAddonResourceUrl(
          safeUrl,
          `/catalog/movie/${encodeURIComponent(cat.id)}.json`
        );
        if (validateSafeAddonBaseUrl(catalogUrl)) {
          movieCatalogDescriptors.push({
            id: `${addon.manifest?.id || safeUrl.hostname}-${cat.id}`,
            addonName,
            catalogName: cat.name ? `${addonName}: ${cat.name}` : addonName,
            catalogUrl,
          });
        }
        if (movieCatalogDescriptors.length >= 10) break;
      }
      if (movieCatalogDescriptors.length >= 10) break;
    }

    const catalogResults = await Promise.allSettled(
      movieCatalogDescriptors.map(async ({id, addonName, catalogName, catalogUrl}) => {
        const resp = await fetch(catalogUrl, {
          headers: {Accept: 'application/json'},
          signal: AbortSignal.timeout(4500),
        });
        if (!resp.ok) return {id, title: catalogName, movies: [] as NormalizedMovie[]};
        const data = (await resp.json()) as {metas?: Array<Record<string, unknown>>};
        const metas = Array.isArray(data.metas) ? data.metas.slice(0, 20) : [];
        return {
          id,
          title: catalogName,
          movies: metas
            .map((m) => normalizeMetaItem(m, 'addon', addonName))
            .filter((m): m is NormalizedMovie => m !== null),
        };
      })
    );

    const addonCatalogRows: Array<{id: string; title: string; movies: NormalizedMovie[]}> = [];
    const catalogMovies: NormalizedMovie[] = [];
    const seenIds = new Set(libraryMovies.map((m) => m.id));
    for (const result of catalogResults) {
      if (result.status !== 'fulfilled') continue;
      if (result.value.movies.length > 0) {
        addonCatalogRows.push(result.value);
      }
      for (const movie of result.value.movies) {
        if (seenIds.has(movie.id)) continue;
        seenIds.add(movie.id);
        catalogMovies.push(movie);
      }
    }

    res.json({
      addons: addons.map((a) => {
        const safeUrl = validateSafeAddonBaseUrl(a.transportUrl);
        return {
          id: a.manifest?.id || a.transportUrl,
          name: a.manifest?.name || safeUrl?.hostname || 'Stremio Plugin',
          version: a.manifest?.version || '',
          manifestUrl: safeUrl?.href || undefined,
          official: Boolean(a.flags?.official),
          hasMovieCatalog: addonSupportsMovieCatalogs(a),
          hasStreams: addonSupportsMovieStreams(a),
        };
      }),
      libraryMovies,
      catalogMovies,
      addonCatalogRows,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build artifacts not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer();
