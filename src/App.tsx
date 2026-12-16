import {Bookmark, Film, Home, Search, Tv} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {MovieDetailModal} from './components/MovieDetailModal';
import {MoviePickerView} from './components/MoviePickerView';
import {NetflixHomeView} from './components/NetflixHomeView';
import {SearchView} from './components/SearchView';
import {StremioLinkView} from './components/StremioLinkView';
import {VideoPlayerModal} from './components/VideoPlayerModal';
import {WatchlistView} from './components/WatchlistView';
import {mergeMovieCatalogs} from './data/curatedDeck';
import {
  fetchPublicCatalogs,
  fetchStremioAccountData,
  fetchStremioSession,
  loadCustomServers,
  loadSavedPicks,
  loadStreamingServerUrl,
  logoutStremioSession,
  persistCustomServers,
  persistSavedPicks,
  persistStreamingServerUrl,
} from './services/stremioClient';
import type {
  AddonSummary,
  AppTab,
  CatalogRow,
  CustomServerConfig,
  MovieItem,
  SavedPick,
  StreamOption,
  StremioUser,
} from './types';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [user, setUser] = useState<StremioUser | null>(null);
  const [authKey, setAuthKey] = useState<string | null>(null);

  const [addons, setAddons] = useState<AddonSummary[]>([]);
  const [libraryMovies, setLibraryMovies] = useState<MovieItem[]>([]);
  const [addonMovies, setAddonMovies] = useState<MovieItem[]>([]);
  const [addonCatalogRows, setAddonCatalogRows] = useState<CatalogRow[]>([]);
  const [syncingData, setSyncingData] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [publicRows, setPublicRows] = useState<CatalogRow[]>([]);
  const [loadingCatalogs, setLoadingCatalogs] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [savedPicks, setSavedPicks] = useState<SavedPick[]>(() =>
    loadSavedPicks()
  );
  const [customServers, setCustomServers] = useState<CustomServerConfig[]>(() =>
    loadCustomServers()
  );
  const [streamingServerUrl, setStreamingServerUrl] = useState<string>(() =>
    loadStreamingServerUrl()
  );

  // Detail modal & Inbuilt Player state
  const [detailMovie, setDetailMovie] = useState<MovieItem | null>(null);
  const [playerState, setPlayerState] = useState<{
    movie: MovieItem;
    stream?: StreamOption | null;
    openServers?: boolean;
  } | null>(null);

  useEffect(() => {
    persistSavedPicks(savedPicks);
  }, [savedPicks]);

  useEffect(() => {
    persistCustomServers(customServers);
  }, [customServers]);

  useEffect(() => {
    persistStreamingServerUrl(streamingServerUrl);
  }, [streamingServerUrl]);

  const loadLivePublicCatalogs = useCallback(async () => {
    setLoadingCatalogs(true);
    setCatalogError(null);
    try {
      const rows = await fetchPublicCatalogs();
      setPublicRows(rows);
    } catch (err) {
      setCatalogError(
        err instanceof Error
          ? err.message
          : 'Unable to load live Cinemeta catalogs.'
      );
    } finally {
      setLoadingCatalogs(false);
    }
  }, []);

  const syncAccountData = useCallback(async (token?: string | null) => {
    setSyncingData(true);
    setSyncError(null);
    try {
      const data = await fetchStremioAccountData(token);
      setAddons(data.addons);
      setLibraryMovies(data.libraryMovies);
      setAddonMovies(data.catalogMovies);
      setAddonCatalogRows(
        Array.isArray(data.addonCatalogRows) ? data.addonCatalogRows : []
      );
    } catch (err) {
      setSyncError(
        err instanceof Error
          ? err.message
          : 'Could not sync your Stremio library and addons.'
      );
    } finally {
      setSyncingData(false);
    }
  }, []);

  useEffect(() => {
    void loadLivePublicCatalogs();
  }, [loadLivePublicCatalogs]);

  useEffect(() => {
    let cancelled = false;
    async function checkSession() {
      try {
        const res = await fetchStremioSession();
        if (cancelled) return;
        if (res.authenticated && res.user) {
          setUser(res.user);
          void syncAccountData(null);
        }
      } catch {
        // Stay unauthenticated
      }
    }
    void checkSession();
    return () => {
      cancelled = true;
    };
  }, [syncAccountData]);

  const handleAuthenticated = useCallback(
    (nextUser: StremioUser, nextAuthKey?: string) => {
      setUser(nextUser);
      setAuthKey(nextAuthKey || null);
      setActiveTab('home');
      void syncAccountData(nextAuthKey || null);
    },
    [syncAccountData]
  );

  const handleDisconnect = useCallback(async () => {
    await logoutStremioSession(authKey);
    setUser(null);
    setAuthKey(null);
    setAddons([]);
    setLibraryMovies([]);
    setAddonMovies([]);
    setAddonCatalogRows([]);
    setSyncError(null);
  }, [authKey]);

  const handlePickMovie = useCallback((movie: MovieItem) => {
    setSavedPicks((prev) => {
      const existing = prev.find((p) => p.id === movie.id);
      if (existing) {
        return [
          {...existing, pickedAt: new Date().toISOString()},
          ...prev.filter((p) => p.id !== movie.id),
        ];
      }
      return [
        {
          ...movie,
          pickedAt: new Date().toISOString(),
          watched: false,
        },
        ...prev,
      ];
    });
  }, []);

  const handleToggleSave = useCallback((movie: MovieItem) => {
    setSavedPicks((prev) => {
      if (prev.some((p) => p.id === movie.id)) {
        return prev.filter((p) => p.id !== movie.id);
      }
      return [
        {
          ...movie,
          pickedAt: new Date().toISOString(),
          watched: false,
        },
        ...prev,
      ];
    });
  }, []);

  const handleToggleWatched = useCallback((movieId: string) => {
    setSavedPicks((prev) =>
      prev.map((item) => {
        if (item.id !== movieId) return item;
        const nextWatched = !item.watched;
        return {
          ...item,
          watched: nextWatched,
          watchedAt: nextWatched ? new Date().toISOString() : undefined,
        };
      })
    );
  }, []);

  const handleRemovePick = useCallback((movieId: string) => {
    setSavedPicks((prev) => prev.filter((item) => item.id !== movieId));
  }, []);

  const handleAddCustomServer = useCallback(
    (
      name: string,
      manifestUrl: string,
      capabilities?: {hasStreams?: boolean; hasMovieCatalog?: boolean}
    ) => {
      setCustomServers((prev) => {
        if (prev.some((s) => s.manifestUrl === manifestUrl)) return prev;
        return [
          ...prev,
          {
            id: `srv-${Date.now()}`,
            name,
            manifestUrl,
            hasStreams: capabilities?.hasStreams,
            hasMovieCatalog: capabilities?.hasMovieCatalog,
          },
        ];
      });
    },
    []
  );

  const handleRemoveCustomServer = useCallback((id: string) => {
    setCustomServers((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const allHomeRows = useMemo(() => {
    const rows: CatalogRow[] = [];
    if (libraryMovies.length > 0) {
      rows.push({
        id: 'stremio-library',
        title: 'From Your Stremio Library',
        movies: libraryMovies,
      });
    }
    if (addonCatalogRows.length > 0) {
      rows.push(...addonCatalogRows);
    } else if (addonMovies.length > 0) {
      rows.push({
        id: 'stremio-addons',
        title: 'Your Installed Stremio Plugins',
        movies: addonMovies,
      });
    }
    rows.push(...publicRows);
    return rows;
  }, [libraryMovies, addonCatalogRows, addonMovies, publicRows]);

  const pickerPool = useMemo(() => {
    const liveMovies = publicRows.flatMap((r) => r.movies);
    if (liveMovies.length > 0 || libraryMovies.length > 0 || addonMovies.length > 0) {
      const seen = new Set<string>();
      const out: MovieItem[] = [];
      for (const m of [...libraryMovies, ...addonMovies, ...liveMovies]) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        out.push(m);
      }
      return out;
    }
    return mergeMovieCatalogs(libraryMovies, addonMovies);
  }, [publicRows, libraryMovies, addonMovies]);

  const unwatchedCount = useMemo(
    () => savedPicks.filter((p) => !p.watched).length,
    [savedPicks]
  );

  const detailSavedItem = useMemo(
    () =>
      detailMovie
        ? savedPicks.find((p) => p.id === detailMovie.id) || null
        : null,
    [detailMovie, savedPicks]
  );

  return (
    <div className="min-h-screen bg-[#0B0C10] text-slate-100 flex flex-col">
      {/* Three-Zone Netflix Fire TV Top Bar */}
      <header className="sticky top-0 z-30 h-14 md:h-16 bg-[#0B0C10]/90 backdrop-blur-md border-b border-white/10">
        <div className="h-full max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-display text-xl font-bold tracking-tight text-[#E50914] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-md"
          >
            StremPick
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {(
              [
                {id: 'home', label: 'Home'},
                {id: 'picker', label: 'Movie Picker'},
                {id: 'search', label: 'Search'},
                {id: 'watchlist', label: `My List (${unwatchedCount})`},
                {id: 'account', label: user ? 'Stremio Account' : 'Link Stremio'},
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-t ${
                  activeTab === item.id
                    ? 'border-[#E50914] text-slate-50 font-semibold'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() =>
                setActiveTab(user ? 'picker' : activeTab === 'account' ? 'home' : 'account')
              }
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E50914] hover:bg-[#f41c27] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {user
                ? 'Surprise Pick'
                : activeTab === 'account'
                  ? 'Browse Movies'
                  : 'Link Stremio'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 py-6 sm:py-8 pb-24 md:pb-12">
        {activeTab === 'home' ? (
          <NetflixHomeView
            catalogRows={allHomeRows}
            loadingCatalogs={loadingCatalogs}
            catalogError={catalogError}
            savedPicks={savedPicks}
            isLinked={Boolean(user)}
            onPlayMovie={(movie, openServers) =>
              setPlayerState({movie, stream: null, openServers: Boolean(openServers)})
            }
            onOpenDetail={(movie) => setDetailMovie(movie)}
            onToggleSave={handleToggleSave}
            onOpenLogin={() => setActiveTab('account')}
            onRetryCatalogs={() => void loadLivePublicCatalogs()}
          />
        ) : activeTab === 'search' ? (
          <SearchView
            libraryMovies={libraryMovies}
            onPlayMovie={(movie) =>
              setPlayerState({movie, stream: null, openServers: false})
            }
            onOpenDetail={(movie) => setDetailMovie(movie)}
          />
        ) : activeTab === 'account' ? (
          <StremioLinkView
            user={user}
            addons={addons}
            customServers={customServers}
            libraryCount={libraryMovies.length}
            addonMoviesCount={addonMovies.length}
            syncingData={syncingData}
            syncError={syncError}
            onAuthenticated={handleAuthenticated}
            onSyncAccountData={() => void syncAccountData(authKey)}
            onDisconnect={handleDisconnect}
            onContinueToPicker={() => setActiveTab('home')}
            onAddCustomServer={handleAddCustomServer}
            onRemoveCustomServer={handleRemoveCustomServer}
          />
        ) : activeTab === 'watchlist' ? (
          <WatchlistView
            savedPicks={savedPicks}
            onPlayMovie={(movie, openServers) =>
              setPlayerState({movie, stream: null, openServers: Boolean(openServers)})
            }
            onToggleWatched={handleToggleWatched}
            onRemovePick={handleRemovePick}
            onBackToPicker={() => setActiveTab('picker')}
          />
        ) : (
          <MoviePickerView
            movies={pickerPool}
            savedPicks={savedPicks}
            isLinked={Boolean(user)}
            onPickMovie={handlePickMovie}
            onPlayMovie={(movie, openServers) =>
              setPlayerState({movie, stream: null, openServers: Boolean(openServers)})
            }
            onRequireLogin={() => setActiveTab('account')}
            onOpenWatchlist={() => setActiveTab('watchlist')}
          />
        )}
      </main>

      {/* Movie Detail Modal */}
      {detailMovie && (
        <MovieDetailModal
          movie={detailMovie}
          isLinked={Boolean(user)}
          isSaved={Boolean(detailSavedItem)}
          isWatched={Boolean(detailSavedItem?.watched)}
          authKey={authKey}
          customServers={customServers}
          onPlay={(stream, openServers) => {
            const target = detailMovie;
            setDetailMovie(null);
            setPlayerState({
              movie: target,
              stream: stream || null,
              openServers: Boolean(openServers),
            });
          }}
          onRequireLogin={() => {
            setDetailMovie(null);
            setActiveTab('account');
          }}
          onToggleSave={handleToggleSave}
          onToggleWatched={handleToggleWatched}
          onClose={() => setDetailMovie(null)}
        />
      )}

      {/* Inbuilt Fire TV Player & Server Selector */}
      {playerState && (
        <VideoPlayerModal
          movie={playerState.movie}
          isLinked={Boolean(user)}
          authKey={authKey}
          customServers={customServers}
          streamingServerUrl={streamingServerUrl}
          initialStream={playerState.stream}
          openServerDrawerInitially={Boolean(playerState.openServers)}
          onAddCustomServer={handleAddCustomServer}
          onRemoveCustomServer={handleRemoveCustomServer}
          onUpdateStreamingServerUrl={setStreamingServerUrl}
          onRequireLogin={() => {
            setPlayerState(null);
            setActiveTab('account');
          }}
          onManagePlugins={() => {
            setPlayerState(null);
            setActiveTab('account');
            window.setTimeout(() => {
              document
                .getElementById('stremio-plugins-manager')
                ?.scrollIntoView({behavior: 'smooth'});
            }, 120);
          }}
          onClose={() => setPlayerState(null)}
        />
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0B0C10]/95 backdrop-blur-md border-t border-white/10 pb-safe"
      >
        <div className="grid grid-cols-5 h-14 items-center">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
              activeTab === 'home' ? 'text-[#E50914]' : 'text-slate-400'
            }`}
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('picker')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
              activeTab === 'picker' ? 'text-[#E50914]' : 'text-slate-400'
            }`}
          >
            <Film className="w-4 h-4" aria-hidden="true" />
            <span>Picker</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
              activeTab === 'search' ? 'text-[#E50914]' : 'text-slate-400'
            }`}
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>Search</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('watchlist')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
              activeTab === 'watchlist' ? 'text-[#E50914]' : 'text-slate-400'
            }`}
          >
            <Bookmark className="w-4 h-4" aria-hidden="true" />
            <span>List ({unwatchedCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('account')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
              activeTab === 'account' ? 'text-[#E50914]' : 'text-slate-400'
            }`}
          >
            <Tv className="w-4 h-4" aria-hidden="true" />
            <span>{user ? 'Account' : 'Link TV'}</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
