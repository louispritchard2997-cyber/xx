import {
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  Loader2,
  LogIn,
  Play,
  Server,
  X,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {fetchMovieMeta, fetchMovieStreams} from '../services/stremioClient';
import type {
  CustomServerConfig,
  MovieItem,
  ServerSource,
  StreamOption,
} from '../types';
import {PosterArtwork} from './PosterArtwork';

interface MovieDetailModalProps {
  movie: MovieItem;
  isLinked: boolean;
  isSaved: boolean;
  isWatched: boolean;
  authKey: string | null;
  customServers: CustomServerConfig[];
  onPlay: (stream?: StreamOption | null, openServers?: boolean) => void;
  onRequireLogin: () => void;
  onToggleSave: (movie: MovieItem) => void;
  onToggleWatched: (movieId: string) => void;
  onClose: () => void;
}

export function MovieDetailModal({
  movie,
  isLinked,
  isSaved,
  isWatched,
  authKey,
  customServers,
  onPlay,
  onRequireLogin,
  onToggleSave,
  onToggleWatched,
  onClose,
}: MovieDetailModalProps) {
  const [richMovie, setRichMovie] = useState<MovieItem>(movie);
  const [awards, setAwards] = useState<string | undefined>();
  const [servers, setServers] = useState<ServerSource[]>([]);
  const [selectedServerFilter, setSelectedServerFilter] = useState<string>('all');
  const [loadingStreams, setLoadingStreams] = useState(true);
  const [backdropFailed, setBackdropFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setRichMovie(movie);
    setSelectedServerFilter('all');
    setBackdropFailed(false);
    setLoadingStreams(true);

    async function loadDetails() {
      const [metaRes, streamsRes] = await Promise.allSettled([
        fetchMovieMeta(movie.id),
        fetchMovieStreams(movie.id, customServers, authKey),
      ]);
      if (cancelled) return;
      if (metaRes.status === 'fulfilled' && metaRes.value.movie) {
        setRichMovie({...movie, ...metaRes.value.movie});
        setAwards(metaRes.value.awards);
      }
      if (streamsRes.status === 'fulfilled') {
        setServers(streamsRes.value);
      }
      setLoadingStreams(false);
    }

    void loadDetails();
    return () => {
      cancelled = true;
    };
  }, [movie, customServers, authKey]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const backdropUrl = richMovie.backdrop || richMovie.poster;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${richMovie.title} details`}
      className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm overflow-y-auto p-3 sm:p-6 lg:p-10 flex items-start justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl rounded-3xl bg-[#14161D] border border-white/15 overflow-hidden shadow-2xl shadow-black/70 my-auto">
        {/* Hero Backdrop Header */}
        <div className="relative h-64 sm:h-80 lg:h-96 bg-[#0B0C10]">
          {backdropUrl && !backdropFailed ? (
            <img
              src={backdropUrl}
              alt={`${richMovie.title} backdrop`}
              referrerPolicy="no-referrer"
              onError={() => setBackdropFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <PosterArtwork movie={richMovie} />
          )}

          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#14161D] via-[#14161D]/55 to-black/30"
          />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>

          <div className="absolute inset-x-6 bottom-6 space-y-4">
            {richMovie.logo ? (
              <img
                src={richMovie.logo}
                alt={richMovie.title}
                referrerPolicy="no-referrer"
                className="max-h-20 sm:max-h-24 w-auto object-contain drop-shadow-lg"
              />
            ) : (
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight text-balance">
                {richMovie.title}
              </h2>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onPlay(null, false)}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-white hover:bg-slate-200 text-slate-950 font-semibold text-sm sm:text-base inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E50914] whitespace-nowrap shrink-0"
              >
                <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                <span>Play</span>
              </button>

              <button
                type="button"
                onClick={() => onPlay(null, true)}
                className="min-h-[48px] px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm inline-flex items-center gap-2 backdrop-blur-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0"
              >
                <Server className="w-4 h-4" aria-hidden="true" />
                <span>Select Server</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleSave(richMovie)}
                className="min-h-[48px] px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-sm inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0"
              >
                {isSaved ? (
                  <>
                    <BookmarkCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                    <span>In My List</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
                    <span>My List</span>
                  </>
                )}
              </button>

              {isSaved && (
                <button
                  type="button"
                  onClick={() => onToggleWatched(richMovie.id)}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-100 text-sm font-medium inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0"
                >
                  <CheckCircle2
                    className={`w-4 h-4 ${isWatched ? 'text-emerald-400' : 'text-slate-400'}`}
                    aria-hidden="true"
                  />
                  <span>{isWatched ? 'Watched' : 'Mark Watched'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Metadata & Available Server Streams */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-8 space-y-3">
              <p className="text-sm text-slate-300 tabular-nums">
                <span>{richMovie.year}</span>
                {richMovie.runtimeMinutes && (
                  <>
                    <span className="mx-2 text-slate-500" aria-hidden="true">
                      ·
                    </span>
                    <span>{richMovie.runtimeMinutes} min</span>
                  </>
                )}
                <span className="mx-2 text-slate-500" aria-hidden="true">
                  ·
                </span>
                <span>{richMovie.genres.join(', ')}</span>
                {richMovie.rating && (
                  <>
                    <span className="mx-2 text-slate-500" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-emerald-400 font-semibold">
                      IMDb {richMovie.rating.toFixed(1)}
                    </span>
                  </>
                )}
              </p>

              <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                {richMovie.overview}
              </p>

              {awards && (
                <p className="text-xs text-slate-400">{awards}</p>
              )}
            </div>

            <div className="md:col-span-4 space-y-2.5 text-xs sm:text-sm text-slate-400">
              {richMovie.cast && richMovie.cast.length > 0 && (
                <p>
                  <span className="text-slate-500">Cast: </span>
                  <span className="text-slate-200">{richMovie.cast.join(', ')}</span>
                </p>
              )}
              {richMovie.director && richMovie.director.length > 0 && (
                <p>
                  <span className="text-slate-500">Director: </span>
                  <span className="text-slate-200">{richMovie.director.join(', ')}</span>
                </p>
              )}
              {!isLinked && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onRequireLogin}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#E50914] hover:bg-[#f41c27] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Login with Stremio for Addon Servers</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Available Servers Preview */}
          <div className="pt-5 border-t border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-slate-100">
                Select Server to Play In-App
              </h3>
              <div className="flex items-center gap-3">
                {loadingStreams && (
                  <span className="text-xs text-slate-400 inline-flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Querying servers</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onPlay(null, true)}
                  className="text-xs font-medium text-amber-400 hover:text-amber-300"
                >
                  Open Full Server Drawer
                </button>
              </div>
            </div>

            {servers.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedServerFilter('all')}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    selectedServerFilter === 'all'
                      ? 'bg-[#E50914] text-white'
                      : 'bg-[#0B0C10] border border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  All Servers ({servers.reduce((acc, s) => acc + s.streams.length, 0)})
                </button>
                {servers.map((srv) => (
                  <button
                    key={srv.serverId}
                    type="button"
                    onClick={() => setSelectedServerFilter(srv.serverId)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      selectedServerFilter === srv.serverId
                        ? 'bg-[#E50914] text-white'
                        : 'bg-[#0B0C10] border border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {srv.serverName} (
                    {srv.error ? 'Offline' : srv.streams.length})
                  </button>
                ))}
              </div>
            )}

            {!loadingStreams && servers.every((s) => s.streams.length === 0) ? (
              <p className="text-sm text-slate-400">
                {isLinked
                  ? 'No streams returned on your connected servers yet. Click Select Server to configure custom addon manifests.'
                  : 'Login with Stremio to load your streaming addon servers, or click Select Server to add a server URL.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                {servers
                  .filter(
                    (srv) =>
                      selectedServerFilter === 'all' ||
                      srv.serverId === selectedServerFilter
                  )
                  .flatMap((srv) =>
                    srv.streams.map((stream) => (
                      <button
                        key={stream.id}
                        type="button"
                        onClick={() => onPlay(stream, false)}
                        className="min-h-[54px] p-3 rounded-xl bg-[#0B0C10] hover:bg-white/10 border border-white/10 flex items-center justify-between gap-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E50914]"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-100 truncate">
                            {stream.serverName} · {stream.label}
                          </p>
                          <p className="text-xs text-slate-400 truncate">
                            {stream.detail}
                          </p>
                        </div>
                        <Play className="w-4 h-4 text-white shrink-0 fill-current" aria-hidden="true" />
                      </button>
                    ))
                  )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
