import {
  BookmarkCheck,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  LogIn,
  Play,
  Server,
  Shuffle,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {searchPublicMovies} from '../services/stremioClient';
import type {CatalogRow, MovieItem, SavedPick} from '../types';
import {PosterArtwork} from './PosterArtwork';

interface NetflixHomeViewProps {
  catalogRows: CatalogRow[];
  loadingCatalogs: boolean;
  catalogError: string | null;
  savedPicks: SavedPick[];
  isLinked: boolean;
  onPlayMovie: (movie: MovieItem, openServers?: boolean) => void;
  onOpenDetail: (movie: MovieItem) => void;
  onToggleSave: (movie: MovieItem) => void;
  onOpenLogin: () => void;
  onRetryCatalogs: () => void;
}

const HOME_GENRES = [
  'All',
  'Action',
  'Sci-Fi',
  'Thriller',
  'Comedy',
  'Drama',
  'Mystery',
  'Horror',
  'Animation',
];

function CarouselRow({
  row,
  savedIds,
  onPlayMovie,
  onOpenDetail,
  onToggleSave,
}: {
  row: CatalogRow;
  savedIds: Set<string>;
  onPlayMovie: (movie: MovieItem) => void;
  onOpenDetail: (movie: MovieItem) => void;
  onToggleSave: (movie: MovieItem) => void;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  function scrollByDirection(dir: -1 | 1) {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({left: dir * Math.max(420, el.clientWidth * 0.78), behavior: 'smooth'});
  }

  return (
    <section aria-label={row.title} className="space-y-3 group/row">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-lg sm:text-xl font-bold text-slate-100 tracking-tight">
          {row.title}
        </h2>

        <div className="hidden sm:flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scrollByDirection(-1)}
            aria-label={`Scroll ${row.title} left`}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => scrollByDirection(1)}
            aria-label={`Scroll ${row.title} right`}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2 scroll-smooth"
      >
        {row.movies.map((movie) => {
          const isSaved = savedIds.has(movie.id);
          return (
            <div
              key={`${row.id}-${movie.id}`}
              className="w-36 sm:w-44 lg:w-48 shrink-0 group/card flex flex-col gap-2"
            >
              <div className="relative aspect-[2/3] rounded-2xl overflow-hidden bg-[#14161D] border border-white/10 group-hover/card:border-white/40 group-focus-within/card:border-white transition-transform duration-200 group-hover/card:scale-[1.03]">
                <button
                  type="button"
                  onClick={() => onOpenDetail(movie)}
                  aria-label={`View ${movie.title}`}
                  className="w-full h-full block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E50914]"
                >
                  <PosterArtwork movie={movie} compact />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent opacity-0 group-hover/card:opacity-100 group-focus-within/card:opacity-100 transition-opacity"
                  />
                </button>

                <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2 opacity-0 group-hover/card:opacity-100 group-focus-within/card:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => onPlayMovie(movie)}
                    aria-label={`Play ${movie.title}`}
                    className="min-h-[36px] min-w-[36px] px-3 rounded-lg bg-white text-slate-950 text-xs font-semibold inline-flex items-center gap-1 shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E50914]"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    <span>Play</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleSave(movie)}
                    aria-label={
                      isSaved
                        ? `Remove ${movie.title} from My List`
                        : `Add ${movie.title} to My List`
                    }
                    className="min-h-[36px] min-w-[36px] rounded-lg bg-black/80 hover:bg-black text-white border border-white/20 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    {isSaved ? (
                      <BookmarkCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenDetail(movie)}
                className="text-left space-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-md"
              >
                <p className="text-sm font-medium text-slate-100 truncate">
                  {movie.title}
                </p>
                <p className="text-xs text-slate-400 truncate tabular-nums">
                  <span>{movie.year}</span>
                  {movie.rating && (
                    <>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span>IMDb {movie.rating.toFixed(1)}</span>
                    </>
                  )}
                </p>
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function NetflixHomeView({
  catalogRows,
  loadingCatalogs,
  catalogError,
  savedPicks,
  isLinked,
  onPlayMovie,
  onOpenDetail,
  onToggleSave,
  onOpenLogin,
  onRetryCatalogs,
}: NetflixHomeViewProps) {
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [genreMovies, setGenreMovies] = useState<MovieItem[]>([]);
  const [loadingGenre, setLoadingGenre] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroBackdropFailed, setHeroBackdropFailed] = useState(false);

  const savedIds = useMemo(
    () => new Set(savedPicks.map((p) => p.id)),
    [savedPicks]
  );

  const heroPool = useMemo(() => {
    const trendingRow = catalogRows.find((r) => r.id === 'trending') || catalogRows[0];
    return (trendingRow?.movies || []).slice(0, 12);
  }, [catalogRows]);

  const heroMovie = heroPool[heroIndex % Math.max(1, heroPool.length)] || null;

  useEffect(() => {
    setHeroBackdropFailed(false);
  }, [heroMovie?.id]);

  useEffect(() => {
    if (selectedGenre === 'All') {
      setGenreMovies([]);
      return;
    }
    let cancelled = false;
    setLoadingGenre(true);
    void searchPublicMovies('', selectedGenre)
      .then((results) => {
        if (!cancelled) setGenreMovies(results);
      })
      .catch(() => {
        if (!cancelled) setGenreMovies([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingGenre(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedGenre]);

  function handleRandomFeatured() {
    if (heroPool.length <= 1) return;
    let next = Math.floor(Math.random() * heroPool.length);
    if (next === heroIndex) next = (heroIndex + 1) % heroPool.length;
    setHeroIndex(next);
  }

  return (
    <div className="space-y-8">
      {/* Netflix-Style Fire TV Hero Billboard */}
      {heroMovie && (
        <section
          aria-label={`Featured: ${heroMovie.title}`}
          className="relative rounded-3xl overflow-hidden bg-[#14161D] border border-white/10 min-h-[380px] sm:min-h-[440px] lg:min-h-[480px] flex items-end"
        >
          {heroMovie.backdrop && !heroBackdropFailed ? (
            <img
              src={heroMovie.backdrop}
              alt={`${heroMovie.title} backdrop`}
              referrerPolicy="no-referrer"
              onError={() => setHeroBackdropFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          ) : (
            <div className="absolute inset-0">
              <PosterArtwork movie={heroMovie} />
            </div>
          )}

          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#0B0C10] via-[#0B0C10]/80 to-transparent"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0B0C10] via-transparent to-black/25"
          />

          <div className="relative z-10 w-full p-6 sm:p-10 lg:p-12 max-w-2xl space-y-4">
            <p className="text-xs sm:text-sm font-semibold text-[#E50914] tracking-wide">
              Featured on StremPick
            </p>

            {heroMovie.logo ? (
              <img
                src={heroMovie.logo}
                alt={heroMovie.title}
                referrerPolicy="no-referrer"
                className="max-h-20 sm:max-h-24 w-auto object-contain"
              />
            ) : (
              <h1 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight text-balance">
                {heroMovie.title}
              </h1>
            )}

            <p className="text-sm text-slate-300 tabular-nums">
              <span>{heroMovie.year}</span>
              {heroMovie.runtimeMinutes && (
                <>
                  <span className="mx-2 text-slate-500" aria-hidden="true">
                    ·
                  </span>
                  <span>{heroMovie.runtimeMinutes} min</span>
                </>
              )}
              <span className="mx-2 text-slate-500" aria-hidden="true">
                ·
              </span>
              <span>{heroMovie.genres.slice(0, 2).join(', ')}</span>
              {heroMovie.rating && (
                <>
                  <span className="mx-2 text-slate-500" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-emerald-400 font-semibold">
                    IMDb {heroMovie.rating.toFixed(1)}
                  </span>
                </>
              )}
            </p>

            <p className="text-sm sm:text-base text-slate-200 line-clamp-3 leading-relaxed">
              {heroMovie.overview}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onPlayMovie(heroMovie, false)}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-white hover:bg-slate-200 text-slate-950 font-semibold text-sm sm:text-base inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E50914] whitespace-nowrap shrink-0"
              >
                <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                <span>Play</span>
              </button>

              <button
                type="button"
                onClick={() => onPlayMovie(heroMovie, true)}
                className="min-h-[48px] px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm sm:text-base inline-flex items-center gap-2 backdrop-blur-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0"
              >
                <Server className="w-4 h-4" aria-hidden="true" />
                <span>Servers</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenDetail(heroMovie)}
                className="min-h-[48px] px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm sm:text-base inline-flex items-center gap-2 backdrop-blur-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0"
              >
                <Info className="w-4 h-4" aria-hidden="true" />
                <span>More Info</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleSave(heroMovie)}
                className="min-h-[48px] px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-100 text-sm font-medium inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0"
              >
                {savedIds.has(heroMovie.id) ? (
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

              <button
                type="button"
                onClick={handleRandomFeatured}
                aria-label="Roll another featured movie"
                className="min-h-[48px] min-w-[48px] px-3.5 py-2.5 rounded-xl bg-black/40 hover:bg-black/70 border border-white/15 text-slate-200 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Shuffle className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      )}

      {!isLinked && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[#14161D] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-slate-100">
              Sign in with Stremio to load your streaming addon servers
            </p>
            <p className="text-xs text-slate-400">
              Link via QR code or Stremio email to select your addon servers and play movies directly inside this player.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenLogin}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#E50914] hover:bg-[#f41c27] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>Login with Stremio</span>
          </button>
        </div>
      )}

      {/* Genre Strip */}
      <div
        role="group"
        aria-label="Browse live catalogs by genre"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1"
      >
        {HOME_GENRES.map((genre) => {
          const active = selectedGenre === genre;
          return (
            <button
              key={genre}
              type="button"
              onClick={() => setSelectedGenre(genre)}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                active
                  ? 'bg-[#E50914] text-white font-semibold'
                  : 'bg-[#14161D] text-slate-300 border border-white/10 hover:border-white/30 hover:text-white'
              }`}
            >
              {genre}
            </button>
          );
        })}
      </div>

      {/* Content Area: Genre Grid or Netflix Carousel Rows */}
      {loadingCatalogs && catalogRows.length === 0 ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-[#E50914]" aria-hidden="true" />
          <p className="text-sm">Loading live movie catalogs from Cinemeta...</p>
        </div>
      ) : catalogError && catalogRows.length === 0 ? (
        <div className="p-8 rounded-3xl bg-[#14161D] border border-white/10 text-center space-y-4">
          <p className="text-sm text-rose-200">{catalogError}</p>
          <button
            type="button"
            onClick={onRetryCatalogs}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#E50914] text-white text-sm font-semibold"
          >
            Retry Live Catalogs
          </button>
        </div>
      ) : selectedGenre !== 'All' ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-slate-100">
              Live {selectedGenre} Movies
            </h2>
            {loadingGenre && (
              <span className="text-xs text-slate-400 inline-flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Updating</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4">
            {genreMovies.map((movie) => (
              <div key={movie.id} className="group/card flex flex-col gap-2">
                <div className="relative aspect-[2/3] rounded-2xl overflow-hidden bg-[#14161D] border border-white/10 group-hover/card:border-white/40 transition-transform duration-200 group-hover/card:scale-[1.03]">
                  <button
                    type="button"
                    onClick={() => onOpenDetail(movie)}
                    aria-label={`View ${movie.title}`}
                    className="w-full h-full block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E50914]"
                  >
                    <PosterArtwork movie={movie} compact />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenDetail(movie)}
                  className="text-left"
                >
                  <p className="text-sm font-medium text-slate-100 truncate">
                    {movie.title}
                  </p>
                  <p className="text-xs text-slate-400 tabular-nums">
                    {movie.year}
                    {movie.rating ? ` · IMDb ${movie.rating.toFixed(1)}` : ''}
                  </p>
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <div className="space-y-9">
          {catalogRows.map((row) => (
            <CarouselRow
              key={row.id}
              row={row}
              savedIds={savedIds}
              onPlayMovie={onPlayMovie}
              onOpenDetail={onOpenDetail}
              onToggleSave={onToggleSave}
            />
          ))}
        </div>
      )}
    </div>
  );
}
