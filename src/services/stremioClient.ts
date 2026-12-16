import type {
  AddonSummary,
  CatalogRow,
  CustomServerConfig,
  MovieItem,
  PluginDirectoryItem,
  SavedPick,
  ServerSource,
  StremioUser,
} from '../types';

const SAVED_PICKS_KEY = 'strempick_saved_picks_v1';
const CUSTOM_SERVERS_KEY = 'strempick_custom_servers_v1';
const STREAMING_SERVER_URL_KEY = 'strempick_streaming_server_url_v1';
const STREMIO_API_BASE = 'https://api.strem.io/api';
const STREMIO_LINK_BASE = 'https://link.stremio.com/api/v2';
const CINEMETA_BASE = 'https://v3-cinemeta.strem.io';

export interface LoginResponse {
  authenticated: boolean;
  authKey?: string;
  user?: StremioUser;
  error?: string;
}

export interface LinkCreateResponse {
  code: string;
  link: string;
}

export interface LinkReadResponse {
  linked: boolean;
  authKey?: string;
  user?: StremioUser;
}

export interface AccountDataResponse {
  addons: AddonSummary[];
  libraryMovies: MovieItem[];
  catalogMovies: MovieItem[];
  addonCatalogRows?: CatalogRow[];
}

export interface MovieMetaResponse {
  movie: MovieItem | null;
  awards?: string;
  trailerStreams: Array<{title?: string; ytId?: string}>;
}

interface ClientAddonDescriptor {
  transportUrl: string;
  flags?: {
    official?: boolean;
    protected?: boolean;
  };
  manifest?: {
    id?: string;
    name?: string;
    version?: string;
    types?: string[];
    resources?: unknown[];
    catalogs?: Array<{
      type: string;
      id: string;
      name?: string;
      extra?: Array<{name: string; isRequired?: boolean}>;
    }>;
  };
}

function extractClientAddonsArray(raw: unknown): ClientAddonDescriptor[] {
  if (Array.isArray(raw)) {
    return raw.filter(
      (item): item is ClientAddonDescriptor => Boolean(item && typeof item === 'object')
    );
  }
  if (raw && typeof raw === 'object') {
    const maybeAddons = (raw as {addons?: unknown}).addons;
    if (Array.isArray(maybeAddons)) {
      return maybeAddons.filter(
        (item): item is ClientAddonDescriptor => Boolean(item && typeof item === 'object')
      );
    }
  }
  return [];
}

function normalizePluginUrl(raw: string, requireManifestSuffix = true): URL | null {
  try {
    const trimmed = raw.trim().replace(/^stremio:\/\//i, 'https://');
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (requireManifestSuffix && !parsed.pathname.endsWith('/manifest.json')) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function buildNativeAddonResourceUrl(manifestUrl: URL, resourcePath: string): string {
  const basePath = manifestUrl.pathname.replace(/\/manifest\.json$/i, '').replace(/\/$/, '');
  const cleanResource = resourcePath.startsWith('/') ? resourcePath : `/${resourcePath}`;
  return `${manifestUrl.origin}${basePath}${cleanResource}${manifestUrl.search}`;
}

function manifestSupportsMovieStreams(manifest?: {
  types?: string[];
  resources?: unknown[];
}): boolean {
  const resources = manifest?.resources;
  if (!Array.isArray(resources)) return false;
  return resources.some((r) => {
    if (r === 'stream') {
      return !Array.isArray(manifest?.types) || manifest.types.length === 0 || manifest.types.includes('movie');
    }
    if (r && typeof r === 'object') {
      const obj = r as {name?: string; types?: string[]};
      if (obj.name === 'stream') {
        if (Array.isArray(obj.types) && obj.types.length > 0) {
          return obj.types.includes('movie');
        }
        return !Array.isArray(manifest?.types) || manifest.types.length === 0 || manifest.types.includes('movie');
      }
    }
    return false;
  });
}

function isNativeCapacitor(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (
    window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}
  ).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

function buildHeaders(authKey?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (authKey) {
    headers['Authorization'] = `Bearer ${authKey}`;
  }
  return headers;
}

function normalizeClientMeta(
  raw: Record<string, unknown>,
  source: 'library' | 'addon',
  sourceLabel: string
): MovieItem | null {
  const id =
    typeof raw.id === 'string'
      ? raw.id
      : typeof raw._id === 'string'
        ? raw._id
        : '';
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
    ? raw.genres.filter((g): g is string => typeof g === 'string').slice(0, 4)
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

  return {
    id,
    title,
    year,
    runtimeMinutes,
    genres: genres.length > 0 ? genres : ['Drama'],
    rating,
    overview:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim()
        : 'Available in live Stremio movie catalogs.',
    poster:
      typeof raw.poster === 'string' && /^https?:\/\//i.test(raw.poster)
        ? raw.poster
        : undefined,
    backdrop:
      typeof raw.background === 'string' && /^https?:\/\//i.test(raw.background)
        ? raw.background
        : undefined,
    logo:
      typeof raw.logo === 'string' && /^https?:\/\//i.test(raw.logo)
        ? raw.logo
        : undefined,
    cast: Array.isArray(raw.cast)
      ? raw.cast.filter((c): c is string => typeof c === 'string').slice(0, 6)
      : undefined,
    director: Array.isArray(raw.director)
      ? raw.director.filter((d): d is string => typeof d === 'string').slice(0, 3)
      : undefined,
    source,
    sourceLabel,
    inStremioLibrary: source === 'library',
  };
}

export async function loginWithStremioCredentials(
  email: string,
  password: string
): Promise<LoginResponse> {
  if (isNativeCapacitor()) {
    const res = await fetch(`${STREMIO_API_BASE}/login`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Accept: 'application/json'},
      body: JSON.stringify({type: 'Auth', email, password, facebook: false}),
    });
    const json = (await res.json()) as {
      result?: {authKey?: string; user?: StremioUser};
      error?: {message?: string} | string;
    };
    if (!res.ok || json.error || !json.result?.authKey) {
      const msg =
        typeof json.error === 'string'
          ? json.error
          : json.error?.message || 'Invalid Stremio email or password.';
      throw new Error(msg);
    }
    return {
      authenticated: true,
      authKey: json.result.authKey,
      user: json.result.user,
    };
  }

  const res = await fetch('/api/stremio/login', {
    method: 'POST',
    headers: buildHeaders(),
    credentials: 'include',
    body: JSON.stringify({email, password}),
  });
  const data = (await res.json()) as LoginResponse;
  if (!res.ok) {
    throw new Error(data.error || 'Could not sign in to Stremio.');
  }
  return data;
}

export async function createStremioQrLink(): Promise<LinkCreateResponse> {
  if (isNativeCapacitor()) {
    const res = await fetch(`${STREMIO_LINK_BASE}/create?type=Create`, {
      method: 'GET',
      headers: {Accept: 'application/json'},
    });
    const json = (await res.json()) as {
      result?: {code?: string; link?: string};
      code?: string;
      link?: string;
      error?: {message?: string};
    };
    const data = json.result ?? json;
    if (!res.ok || !data.code) {
      throw new Error(json.error?.message || 'Could not create QR pairing code.');
    }
    return {
      code: data.code,
      link:
        data.link ||
        `https://link.stremio.com/?code=${encodeURIComponent(data.code)}`,
    };
  }

  const res = await fetch('/api/stremio/link/create', {
    method: 'GET',
    headers: {'X-Requested-With': 'XMLHttpRequest'},
    credentials: 'include',
  });
  const data = (await res.json()) as LinkCreateResponse & {error?: string};
  if (!res.ok || !data.code) {
    throw new Error(data.error || 'Could not create QR pairing code.');
  }
  return data;
}

export async function pollStremioQrLink(code: string): Promise<LinkReadResponse> {
  if (isNativeCapacitor()) {
    const res = await fetch(
      `${STREMIO_LINK_BASE}/read?type=Read&code=${encodeURIComponent(code)}`,
      {method: 'GET', headers: {Accept: 'application/json'}}
    );
    if (!res.ok) return {linked: false};
    const json = (await res.json()) as {
      result?: {authKey?: string; user?: StremioUser};
      authKey?: string;
      user?: StremioUser;
    };
    const data = json.result ?? json;
    if (data?.authKey) {
      return {linked: true, authKey: data.authKey, user: data.user};
    }
    return {linked: false};
  }

  const res = await fetch(
    `/api/stremio/link/read?code=${encodeURIComponent(code)}`,
    {
      method: 'GET',
      headers: {'X-Requested-With': 'XMLHttpRequest'},
      credentials: 'include',
    }
  );
  if (!res.ok) {
    return {linked: false};
  }
  return (await res.json()) as LinkReadResponse;
}

export async function fetchStremioSession(
  authKey?: string | null
): Promise<{authenticated: boolean; user?: StremioUser}> {
  if (isNativeCapacitor()) {
    if (!authKey) return {authenticated: false};
    const res = await fetch(`${STREMIO_API_BASE}/getUser`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Accept: 'application/json'},
      body: JSON.stringify({type: 'GetUser', authKey}),
    });
    if (!res.ok) return {authenticated: false};
    const json = (await res.json()) as {result?: StremioUser};
    return json.result
      ? {authenticated: true, user: json.result}
      : {authenticated: false};
  }

  const res = await fetch('/api/stremio/session', {
    method: 'GET',
    headers: buildHeaders(authKey),
    credentials: 'include',
  });
  if (!res.ok) return {authenticated: false};
  return (await res.json()) as {authenticated: boolean; user?: StremioUser};
}

export async function logoutStremioSession(
  authKey?: string | null
): Promise<void> {
  if (isNativeCapacitor()) {
    if (authKey) {
      await fetch(`${STREMIO_API_BASE}/logout`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({type: 'Logout', authKey}),
      });
    }
    return;
  }

  await fetch('/api/stremio/logout', {
    method: 'POST',
    headers: buildHeaders(authKey),
    credentials: 'include',
  });
}

export async function fetchStremioAccountData(
  authKey?: string | null
): Promise<AccountDataResponse> {
  if (isNativeCapacitor()) {
    if (!authKey) throw new Error('Not signed in to Stremio.');
    const [addonsRes, libraryRes] = await Promise.all([
      fetch(`${STREMIO_API_BASE}/addonCollectionGet`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        body: JSON.stringify({type: 'AddonCollectionGet', authKey, update: true}),
      }).then((r) => r.json() as Promise<{result?: unknown}>),
      fetch(`${STREMIO_API_BASE}/datastoreGet`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        body: JSON.stringify({
          type: 'DatastoreGet',
          authKey,
          collection: 'libraryItem',
          ids: [],
          all: true,
        }),
      }).then((r) => r.json() as Promise<{result?: Array<Record<string, unknown>>}>),
    ]);

    const rawAddons = extractClientAddonsArray(addonsRes.result);
    const addons = await Promise.all(
      rawAddons.map(async (addon) => {
        const parsed = normalizePluginUrl(addon.transportUrl || '', false);
        if (
          parsed &&
          (!addon.manifest || !Array.isArray(addon.manifest.resources))
        ) {
          try {
            const mResp = await fetch(parsed.href);
            if (mResp.ok) {
              const liveManifest =
                (await mResp.json()) as ClientAddonDescriptor['manifest'];
              return {...addon, manifest: liveManifest || addon.manifest};
            }
          } catch {
            // Keep cached descriptor
          }
        }
        return addon;
      })
    );

    const libraryRaw = Array.isArray(libraryRes.result) ? libraryRes.result : [];
    const libraryMovies = libraryRaw
      .filter((item) => item.type === 'movie' && item.removed !== true)
      .slice(0, 60)
      .map((item) => normalizeClientMeta(item, 'library', 'Stremio Library'))
      .filter((m): m is MovieItem => m !== null);

    const movieCatalogDescriptors: Array<{
      id: string;
      addonName: string;
      catalogName: string;
      catalogUrl: string;
    }> = [];
    for (const addon of addons) {
      const parsed = normalizePluginUrl(addon.transportUrl || '', false);
      if (!parsed) continue;
      if (
        addon.manifest?.id === 'com.linvo.cinemeta' ||
        addon.manifest?.id === 'org.stremio.cinemeta'
      ) {
        continue;
      }
      const addonName = addon.manifest?.name || parsed.hostname;
      for (const cat of addon.manifest?.catalogs || []) {
        if (cat.type !== 'movie' || typeof cat.id !== 'string') continue;
        const requiresSearch = Array.isArray(cat.extra)
          ? cat.extra.some((ex) => ex.name === 'search' && ex.isRequired)
          : false;
        if (requiresSearch) continue;
        movieCatalogDescriptors.push({
          id: `${addon.manifest?.id || parsed.hostname}-${cat.id}`,
          addonName,
          catalogName: cat.name ? `${addonName}: ${cat.name}` : addonName,
          catalogUrl: buildNativeAddonResourceUrl(
            parsed,
            `/catalog/movie/${encodeURIComponent(cat.id)}.json`
          ),
        });
        if (movieCatalogDescriptors.length >= 10) break;
      }
      if (movieCatalogDescriptors.length >= 10) break;
    }

    const catalogResults = await Promise.allSettled(
      movieCatalogDescriptors.map(async ({id, addonName, catalogName, catalogUrl}) => {
        const resp = await fetch(catalogUrl);
        if (!resp.ok) return {id, title: catalogName, movies: [] as MovieItem[]};
        const json = (await resp.json()) as {metas?: Array<Record<string, unknown>>};
        return {
          id,
          title: catalogName,
          movies: (json.metas || [])
            .slice(0, 20)
            .map((m) => normalizeClientMeta(m, 'addon', addonName))
            .filter((m): m is MovieItem => m !== null),
        };
      })
    );

    const addonCatalogRows: CatalogRow[] = [];
    const catalogMovies: MovieItem[] = [];
    const seenIds = new Set(libraryMovies.map((m) => m.id));
    for (const r of catalogResults) {
      if (r.status !== 'fulfilled') continue;
      if (r.value.movies.length > 0) addonCatalogRows.push(r.value);
      for (const m of r.value.movies) {
        if (seenIds.has(m.id)) continue;
        seenIds.add(m.id);
        catalogMovies.push(m);
      }
    }

    return {
      addons: addons.map((a) => {
        const parsed = normalizePluginUrl(a.transportUrl || '', false);
        return {
          id: a.manifest?.id || a.transportUrl,
          name: a.manifest?.name || parsed?.hostname || 'Stremio Plugin',
          version: a.manifest?.version || '',
          manifestUrl: parsed?.href,
          official: Boolean(a.flags?.official),
          hasMovieCatalog: Boolean(
            a.manifest?.catalogs?.some((c) => c.type === 'movie')
          ),
          hasStreams: manifestSupportsMovieStreams(a.manifest),
        };
      }),
      libraryMovies,
      catalogMovies,
      addonCatalogRows,
    };
  }

  const res = await fetch('/api/stremio/account-data', {
    method: 'GET',
    headers: buildHeaders(authKey),
    credentials: 'include',
  });
  const data = (await res.json()) as AccountDataResponse & {error?: string};
  if (!res.ok) {
    throw new Error(data.error || 'Could not load Stremio library and addons.');
  }
  return data;
}

export async function fetchPublicCatalogs(): Promise<CatalogRow[]> {
  if (isNativeCapacitor()) {
    const defs = [
      {id: 'trending', title: 'Trending Now', path: '/catalog/movie/top.json'},
      {id: 'top-rated', title: 'Top Rated on IMDb', path: '/catalog/movie/imdbRating.json'},
      {id: 'recent', title: 'New & Recent Releases', path: '/catalog/movie/year/genre=2025.json'},
      {id: 'action', title: 'Action & Adventure', path: '/catalog/movie/top/genre=Action.json'},
      {id: 'scifi', title: 'Sci-Fi & Futures', path: '/catalog/movie/top/genre=Sci-Fi.json'},
      {id: 'thriller', title: 'Suspense & Thrillers', path: '/catalog/movie/top/genre=Thriller.json'},
      {id: 'comedy', title: 'Comedy Picks', path: '/catalog/movie/top/genre=Comedy.json'},
    ];
    const settled = await Promise.allSettled(
      defs.map(async (def) => {
        const resp = await fetch(`${CINEMETA_BASE}${def.path}`);
        const json = (await resp.json()) as {metas?: Array<Record<string, unknown>>};
        const movies = (json.metas || [])
          .slice(0, 24)
          .map((m) => normalizeClientMeta(m, 'addon', 'Cinemeta'))
          .filter((m): m is MovieItem => m !== null);
        return {id: def.id, title: def.title, movies};
      })
    );
    return settled
      .filter(
        (r): r is PromiseFulfilledResult<CatalogRow> =>
          r.status === 'fulfilled' && r.value.movies.length > 0
      )
      .map((r) => r.value);
  }

  const res = await fetch('/api/stremio/public-catalogs', {
    method: 'GET',
    headers: {'X-Requested-With': 'XMLHttpRequest'},
  });
  if (!res.ok) {
    throw new Error('Could not fetch live movie catalogs.');
  }
  const data = (await res.json()) as {rows?: CatalogRow[]};
  return Array.isArray(data.rows) ? data.rows : [];
}

export async function searchPublicMovies(
  query: string,
  genre?: string
): Promise<MovieItem[]> {
  if (isNativeCapacitor()) {
    const path = query.trim()
      ? `/catalog/movie/top/search=${encodeURIComponent(query.trim())}.json`
      : genre && genre !== 'All'
        ? `/catalog/movie/top/genre=${encodeURIComponent(genre)}.json`
        : '/catalog/movie/top.json';
    const resp = await fetch(`${CINEMETA_BASE}${path}`);
    if (!resp.ok) return [];
    const json = (await resp.json()) as {metas?: Array<Record<string, unknown>>};
    return (json.metas || [])
      .slice(0, 40)
      .map((m) => normalizeClientMeta(m, 'addon', 'Cinemeta'))
      .filter((m): m is MovieItem => m !== null);
  }

  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (genre && genre !== 'All') params.set('genre', genre);
  const res = await fetch(`/api/stremio/public-search?${params.toString()}`, {
    method: 'GET',
    headers: {'X-Requested-With': 'XMLHttpRequest'},
  });
  if (!res.ok) {
    throw new Error('Live movie search failed.');
  }
  const data = (await res.json()) as {movies?: MovieItem[]};
  return Array.isArray(data.movies) ? data.movies : [];
}

export async function fetchMovieMeta(id: string): Promise<MovieMetaResponse> {
  if (isNativeCapacitor()) {
    const resp = await fetch(
      `${CINEMETA_BASE}/meta/movie/${encodeURIComponent(id)}.json`
    );
    if (!resp.ok) return {movie: null, trailerStreams: []};
    const json = (await resp.json()) as {meta?: Record<string, unknown>};
    return {
      movie: json.meta ? normalizeClientMeta(json.meta, 'addon', 'Cinemeta') : null,
      awards: typeof json.meta?.awards === 'string' ? json.meta.awards : undefined,
      trailerStreams: Array.isArray(json.meta?.trailerStreams)
        ? (json.meta!.trailerStreams as Array<{title?: string; ytId?: string}>)
        : [],
    };
  }

  const res = await fetch(`/api/stremio/meta/${encodeURIComponent(id)}`, {
    method: 'GET',
    headers: {'X-Requested-With': 'XMLHttpRequest'},
  });
  if (!res.ok) {
    return {movie: null, trailerStreams: []};
  }
  return (await res.json()) as MovieMetaResponse;
}

export async function fetchPluginDirectory(): Promise<PluginDirectoryItem[]> {
  if (isNativeCapacitor()) {
    const [officialRes, communityRes] = await Promise.allSettled([
      fetch(`${CINEMETA_BASE}/addon_catalog/movie/official.json`).then((r) =>
        r.ok ? r.json() : {addons: []}
      ),
      fetch(`${CINEMETA_BASE}/addon_catalog/movie/community.json`).then((r) =>
        r.ok ? r.json() : {addons: []}
      ),
    ]);
    const plugins: PluginDirectoryItem[] = [];
    const seen = new Set<string>();
    const process = (
      rawList: unknown,
      category: 'official' | 'community'
    ) => {
      if (!Array.isArray(rawList)) return;
      for (const entry of rawList as Array<{
        transportUrl?: string;
        manifest?: {
          id?: string;
          name?: string;
          description?: string;
          version?: string;
          logo?: string;
          types?: string[];
          resources?: unknown[];
          catalogs?: Array<{type?: string}>;
          behaviorHints?: {configurable?: boolean};
        };
      }>) {
        const parsed = normalizePluginUrl(entry.transportUrl || '');
        if (!parsed || seen.has(parsed.href)) continue;
        const hasStreams = manifestSupportsMovieStreams(entry.manifest);
        const hasMovieCatalog = Boolean(
          entry.manifest?.catalogs?.some((c) => c.type === 'movie')
        );
        if (!hasStreams && !hasMovieCatalog) continue;
        seen.add(parsed.href);
        plugins.push({
          id: entry.manifest?.id || parsed.href,
          name: entry.manifest?.name || parsed.hostname,
          description: entry.manifest?.description || 'Stremio movie plugin',
          version: entry.manifest?.version || '',
          logo:
            typeof entry.manifest?.logo === 'string' &&
            /^https?:\/\//i.test(entry.manifest.logo)
              ? entry.manifest.logo
              : undefined,
          manifestUrl: parsed.href,
          hasStreams,
          hasMovieCatalog,
          configurable: Boolean(entry.manifest?.behaviorHints?.configurable),
          category,
        });
        if (plugins.length >= 60) break;
      }
    };
    if (officialRes.status === 'fulfilled') {
      process((officialRes.value as {addons?: unknown}).addons, 'official');
    }
    if (communityRes.status === 'fulfilled') {
      process((communityRes.value as {addons?: unknown}).addons, 'community');
    }
    return plugins;
  }

  const res = await fetch('/api/stremio/plugin-directory', {
    method: 'GET',
    headers: {'X-Requested-With': 'XMLHttpRequest'},
  });
  if (!res.ok) {
    throw new Error('Could not fetch Stremio plugin directory.');
  }
  const data = (await res.json()) as {plugins?: PluginDirectoryItem[]};
  return Array.isArray(data.plugins) ? data.plugins : [];
}

export async function inspectStremioPlugin(
  manifestUrl: string
): Promise<PluginDirectoryItem> {
  if (isNativeCapacitor()) {
    const parsed = normalizePluginUrl(manifestUrl);
    if (!parsed) {
      throw new Error(
        'Enter a valid HTTPS or stremio:// plugin URL ending in /manifest.json.'
      );
    }
    const resp = await fetch(parsed.href);
    if (!resp.ok) {
      throw new Error(`Plugin manifest returned HTTP ${resp.status}.`);
    }
    const manifest = (await resp.json()) as {
      id?: string;
      name?: string;
      description?: string;
      version?: string;
      logo?: string;
      types?: string[];
      resources?: unknown[];
      catalogs?: Array<{type?: string}>;
    };
    if (!manifest?.name) {
      throw new Error('Invalid Stremio plugin manifest JSON.');
    }
    return {
      id: manifest.id || parsed.href,
      name: manifest.name,
      description: manifest.description || '',
      version: manifest.version || '',
      logo:
        typeof manifest.logo === 'string' && /^https?:\/\//i.test(manifest.logo)
          ? manifest.logo
          : undefined,
      manifestUrl: parsed.href,
      hasStreams: manifestSupportsMovieStreams(manifest),
      hasMovieCatalog: Boolean(
        manifest.catalogs?.some((c) => c.type === 'movie')
      ),
    };
  }

  const res = await fetch('/api/stremio/inspect-plugin', {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify({manifestUrl}),
  });
  const data = (await res.json()) as {
    plugin?: PluginDirectoryItem;
    error?: string;
  };
  if (!res.ok || !data.plugin) {
    throw new Error(data.error || 'Could not inspect Stremio plugin manifest.');
  }
  return data.plugin;
}

export async function fetchMovieStreams(
  movieId: string,
  customServers: CustomServerConfig[],
  authKey?: string | null
): Promise<ServerSource[]> {
  if (isNativeCapacitor()) {
    const streamAddons: Array<{
      id: string;
      name: string;
      manifestUrl: URL;
      sourceOrigin: 'account' | 'custom';
    }> = [];
    const seenBase = new Set<string>();

    if (authKey) {
      try {
        const addonsRes = (await fetch(`${STREMIO_API_BASE}/addonCollectionGet`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json', Accept: 'application/json'},
          body: JSON.stringify({type: 'AddonCollectionGet', authKey, update: true}),
        }).then((r) => r.json())) as {result?: unknown};
        const addons = extractClientAddonsArray(addonsRes.result);
        for (const addon of addons) {
          const parsedUrl = normalizePluginUrl(addon.transportUrl || '', false);
          if (!parsedUrl) continue;
          let hasStream = manifestSupportsMovieStreams(addon.manifest);
          let resolvedName = addon.manifest?.name || parsedUrl.hostname;
          let resolvedId = addon.manifest?.id || parsedUrl.href;
          if (!addon.manifest || !Array.isArray(addon.manifest.resources)) {
            try {
              const mResp = await fetch(parsedUrl.href);
              if (mResp.ok) {
                const liveManifest =
                  (await mResp.json()) as ClientAddonDescriptor['manifest'];
                hasStream = manifestSupportsMovieStreams(liveManifest);
                if (liveManifest?.name) resolvedName = liveManifest.name;
                if (liveManifest?.id) resolvedId = liveManifest.id;
              }
            } catch {
              // Skip unreachable manifest
            }
          }
          if (!hasStream) continue;
          const dedupKey = `${parsedUrl.origin}${parsedUrl.pathname}${parsedUrl.search}`;
          if (!seenBase.has(dedupKey)) {
            seenBase.add(dedupKey);
            streamAddons.push({
              id: resolvedId,
              name: resolvedName,
              manifestUrl: parsedUrl,
              sourceOrigin: 'account',
            });
          }
        }
      } catch {
        // Continue with custom servers and trailers
      }
    }

    for (const cs of customServers) {
      const parsedUrl = normalizePluginUrl(cs.manifestUrl);
      if (!parsedUrl) continue;
      const dedupKey = `${parsedUrl.origin}${parsedUrl.pathname}${parsedUrl.search}`;
      if (!seenBase.has(dedupKey)) {
        seenBase.add(dedupKey);
        streamAddons.push({
          id: cs.id,
          name: cs.name,
          manifestUrl: parsedUrl,
          sourceOrigin: 'custom',
        });
      }
    }

    const [addonResults, meta] = await Promise.all([
      Promise.allSettled(
        streamAddons.slice(0, 50).map(async (srv) => {
          const streamUrl = buildNativeAddonResourceUrl(
            srv.manifestUrl,
            `/stream/movie/${encodeURIComponent(movieId)}.json`
          );
          const resp = await fetch(streamUrl);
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
          const streams = (json.streams || [])
            .slice(0, 150)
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
                typeof s.ytId === 'string' ? s.ytId : undefined;
              const infoHash =
                typeof s.infoHash === 'string' ? s.infoHash.toLowerCase() : undefined;
              const externalUrl =
                typeof s.externalUrl === 'string' && /^https?:\/\//i.test(s.externalUrl)
                  ? s.externalUrl
                  : undefined;
              const fileIdx =
                typeof s.fileIdx === 'number' ? s.fileIdx : undefined;
              const kind = directUrl
                ? ('direct' as const)
                : ytId
                  ? ('youtube' as const)
                  : infoHash
                    ? ('torrent' as const)
                    : externalUrl
                      ? ('external' as const)
                      : null;
              if (!kind) return null;
              return {
                id: `${srv.id}-${idx}`,
                serverId: srv.id,
                serverName: srv.name,
                label: name,
                detail: titleText.replace(/\n+/g, ' · '),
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
            streams,
          };
        })
      ),
      fetchMovieMeta(movieId),
    ]);

    const servers: ServerSource[] = [];
    for (const r of addonResults) {
      if (r.status === 'fulfilled' && r.value) servers.push(r.value);
    }

    const trailers = (meta.trailerStreams || [])
      .filter((t) => typeof t.ytId === 'string')
      .slice(0, 4)
      .map((t, idx) => ({
        id: `cinemeta-trailer-${idx}`,
        serverId: 'cinemeta-trailers',
        serverName: 'Cinemeta Trailers',
        label: idx === 0 ? 'Official Trailer' : `Trailer ${idx + 1}`,
        detail: `${t.title || 'Movie'} · HD Embed`,
        quality: 'HD',
        kind: 'youtube' as const,
        ytId: t.ytId,
      }));
    servers.push({
      serverId: 'cinemeta-trailers',
      serverName: 'Cinemeta Trailers',
      kind: 'trailer',
      sourceOrigin: 'trailer',
      streams: trailers,
    });
    return servers;
  }

  const res = await fetch('/api/stremio/streams', {
    method: 'POST',
    headers: buildHeaders(authKey),
    credentials: 'include',
    body: JSON.stringify({
      id: movieId,
      customServers: customServers.map((s) => ({
        name: s.name,
        manifestUrl: s.manifestUrl,
      })),
    }),
  });
  if (!res.ok) {
    throw new Error('Could not query movie servers.');
  }
  const data = (await res.json()) as {servers?: ServerSource[]};
  return Array.isArray(data.servers) ? data.servers : [];
}

export function loadSavedPicks(): SavedPick[] {
  try {
    const raw = window.localStorage.getItem(SAVED_PICKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedPick =>
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.title === 'string'
    );
  } catch {
    return [];
  }
}

export function persistSavedPicks(picks: SavedPick[]): void {
  try {
    window.localStorage.setItem(SAVED_PICKS_KEY, JSON.stringify(picks));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCustomServers(): CustomServerConfig[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_SERVERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomServerConfig =>
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.manifestUrl === 'string'
    );
  } catch {
    return [];
  }
}

export function persistCustomServers(servers: CustomServerConfig[]): void {
  try {
    window.localStorage.setItem(CUSTOM_SERVERS_KEY, JSON.stringify(servers));
  } catch {
    // Ignore
  }
}

export function loadStreamingServerUrl(): string {
  try {
    return (
      window.localStorage.getItem(STREAMING_SERVER_URL_KEY) ||
      'http://127.0.0.1:11470'
    );
  } catch {
    return 'http://127.0.0.1:11470';
  }
}

export function persistStreamingServerUrl(url: string): void {
  try {
    window.localStorage.setItem(STREAMING_SERVER_URL_KEY, url.trim());
  } catch {
    // Ignore
  }
}
