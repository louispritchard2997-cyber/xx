import {
  BookmarkCheck,
  BookmarkPlus,
  Check,
  LogIn,
  Play,
  RotateCcw,
  Server,
  Shuffle,
  Undo2,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from 'react';
import type {MovieItem, SavedPick} from '../types';
import {PosterArtwork} from './PosterArtwork';

interface MoviePickerViewProps {
  movies: MovieItem[];
  savedPicks: SavedPick[];
  isLinked: boolean;
  onPickMovie: (movie: MovieItem) => void;
  onPlayMovie: (movie: MovieItem, openServers?: boolean) => void;
  onRequireLogin: () => void;
  onOpenWatchlist: () => void;
}

type SourceFilter = 'all' | 'library' | 'addon';

export function MoviePickerView({
  movies,
  savedPicks,
  isLinked,
  onPickMovie,
  onPlayMovie,
  onRequireLogin,
  onOpenWatchlist,
}: MoviePickerViewProps) {
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [justPickedTitle, setJustPickedTitle] = useState<string | null>(null);
  const [rollTick, setRollTick] = useState(false);

  // Swipe / Drag state
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{x: number; pointerId: number} | null>(null);

  const savedIdSet = useMemo(
    () => new Set(savedPicks.map((p) => p.id)),
    [savedPicks]
  );

  const genres = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of movies) {
      for (const g of m.genres) {
        counts.set(g, (counts.get(g) || 0) + 1);
      }
    }
    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name);
    return ['All', ...sorted];
  }, [movies]);

  const filteredMovies = useMemo(() => {
    const skippedSet = new Set(skippedIds);
    return movies.filter((m) => {
      if (skippedSet.has(m.id)) return false;
      if (sourceFilter === 'library' && m.source !== 'library') return false;
      if (sourceFilter === 'addon' && m.source !== 'addon') return false;
      if (selectedGenre !== 'All' && !m.genres.includes(selectedGenre)) {
        return false;
      }
      return true;
    });
  }, [movies, skippedIds, sourceFilter, selectedGenre]);

  const safeIndex =
    filteredMovies.length > 0 ? activeIndex % filteredMovies.length : 0;
  const currentMovie = filteredMovies[safeIndex] || null;
  const upNextMovies = useMemo(() => {
    if (filteredMovies.length <= 1) return [];
    const items: Array<{movie: MovieItem; index: number}> = [];
    const limit = Math.min(4, filteredMovies.length - 1);
    for (let offset = 1; offset <= limit; offset++) {
      const idx = (safeIndex + offset) % filteredMovies.length;
      items.push({movie: filteredMovies[idx], index: idx});
    }
    return items;
  }, [filteredMovies, safeIndex]);

  const handleSkip = useCallback(() => {
    if (!currentMovie) return;
    setDragX(0);
    setSkippedIds((prev) => [...prev, currentMovie.id]);
    setActiveIndex(0);
  }, [currentMovie]);

  const handlePick = useCallback(() => {
    if (!currentMovie) return;
    setDragX(0);
    onPickMovie(currentMovie);
    setJustPickedTitle(currentMovie.title);
    if (filteredMovies.length > 1) {
      setActiveIndex((prev) => (prev + 1) % filteredMovies.length);
    }
  }, [currentMovie, filteredMovies.length, onPickMovie]);

  const handleRollRandom = useCallback(() => {
    if (filteredMovies.length <= 1) return;
    setRollTick(true);
    let nextIdx = Math.floor(Math.random() * filteredMovies.length);
    if (nextIdx === safeIndex) {
      nextIdx = (safeIndex + 1) % filteredMovies.length;
    }
    setActiveIndex(nextIdx);
    window.setTimeout(() => setRollTick(false), 180);
  }, [filteredMovies.length, safeIndex]);

  const handleUndoSkip = useCallback(() => {
    setSkippedIds((prev) => prev.slice(0, -1));
    setActiveIndex(0);
  }, []);

  const handleResetSkipped = useCallback(() => {
    setSkippedIds([]);
    setActiveIndex(0);
  }, []);

  useEffect(() => {
    if (!justPickedTitle) return;
    const t = window.setTimeout(() => setJustPickedTitle(null), 3200);
    return () => window.clearTimeout(t);
  }, [justPickedTitle]);

  // Fire TV D-pad & keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleRollRandom();
      } else if (
        e.key === 'ArrowLeft' &&
        target?.tagName !== 'BUTTON' &&
        target?.tagName !== 'A'
      ) {
        e.preventDefault();
        handleSkip();
      } else if (
        e.key === 'ArrowRight' &&
        target?.tagName !== 'BUTTON' &&
        target?.tagName !== 'A'
      ) {
        e.preventDefault();
        handlePick();
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePick, handleRollRandom, handleSkip]);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest('a, button')) return;
    dragStartRef.current = {x: e.clientX, pointerId: e.pointerId};
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!dragStartRef.current || dragStartRef.current.pointerId !== e.pointerId) {
      return;
    }
    setDragX(e.clientX - dragStartRef.current.x);
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    if (!dragStartRef.current || dragStartRef.current.pointerId !== e.pointerId) {
      return;
    }
    const delta = e.clientX - dragStartRef.current.x;
    dragStartRef.current = null;
    setIsDragging(false);

    if (delta > 95) {
      handlePick();
    } else if (delta < -95) {
      handleSkip();
    } else {
      setDragX(0);
    }
  }

  const swipeLabel =
    dragX > 45 ? 'PICK & SAVE' : dragX < -45 ? 'SKIP' : null;
  const isAlreadySaved = currentMovie ? savedIdSet.has(currentMovie.id) : false;

  return (
    <div className="space-y-6">
      {/* Genre & Source Filter Controls */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-50 tracking-tight">
              Tonight’s Movie Picker
            </h1>
            <p className="text-sm text-slate-400">
              <span>{filteredMovies.length} ready to pick</span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="hidden sm:inline">
                Swipe card or use D-pad arrows (Left skip, Right pick, R random)
              </span>
              <span className="sm:hidden">Swipe card or tap below</span>
            </p>
          </div>

          {isLinked && (
            <div
              role="group"
              aria-label="Filter by catalog source"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#14161D] border border-white/10"
            >
              {(
                [
                  {id: 'all', label: 'All Catalogs'},
                  {id: 'library', label: 'My Library'},
                  {id: 'addon', label: 'Addons'},
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSourceFilter(tab.id);
                    setActiveIndex(0);
                  }}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    sourceFilter === tab.id
                      ? 'bg-amber-400 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div
          role="group"
          aria-label="Filter movies by genre"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1"
        >
          {genres.map((genre) => {
            const active = selectedGenre === genre;
            return (
              <button
                key={genre}
                type="button"
                onClick={() => {
                  setSelectedGenre(genre);
                  setActiveIndex(0);
                }}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  active
                    ? 'bg-amber-400 text-slate-950 font-semibold'
                    : 'bg-[#14161D] text-slate-300 border border-white/10 hover:border-white/25 hover:text-white'
                }`}
              >
                {genre}
              </button>
            );
          })}
        </div>
      </div>

      {justPickedTitle && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-sm text-emerald-200 flex items-center justify-between gap-4"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Saved “{justPickedTitle}” to your watchlist</span>
          </span>
          <button
            type="button"
            onClick={onOpenWatchlist}
            className="min-h-[36px] px-3 py-1 rounded-lg bg-emerald-400/20 hover:bg-emerald-400/30 text-emerald-100 text-xs font-semibold whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            View Watchlist
          </button>
        </div>
      )}

      {/* Main 16:9 Fire TV Stage */}
      {!currentMovie ? (
        <div className="p-10 rounded-3xl bg-[#14161D] border border-white/10 text-center space-y-4">
          <h2 className="font-display text-2xl font-semibold text-slate-100">
            No more movies in {selectedGenre === 'All' ? 'this view' : selectedGenre}
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            You skipped all available cards for this filter. Reset skipped titles or choose another genre.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {skippedIds.length > 0 && (
              <button
                type="button"
                onClick={handleResetSkipped}
                className="min-h-[48px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Restore {skippedIds.length} Skipped</span>
              </button>
            )}
            {selectedGenre !== 'All' && (
              <button
                type="button"
                onClick={() => setSelectedGenre('All')}
                className="min-h-[48px] px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 font-medium text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                Show All Genres
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left / Center: Featured Swipeable Card + Fire TV Action Controls */}
          <div className="lg:col-span-7 space-y-4">
            <div
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => {
                dragStartRef.current = null;
                setIsDragging(false);
                setDragX(0);
              }}
              style={{
                transform: `translate3d(${dragX}px, 0, 0) rotate(${dragX * 0.03}deg) scale(${rollTick ? 0.985 : 1})`,
                transition: isDragging
                  ? 'none'
                  : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
              className="relative rounded-3xl bg-[#14161D] border border-white/15 overflow-hidden shadow-2xl shadow-black/50 touch-pan-y select-none cursor-grab active:cursor-grabbing"
            >
              {swipeLabel && (
                <div
                  className={`absolute top-5 z-20 px-4 py-1.5 rounded-lg font-display font-bold text-sm tracking-wider ${
                    dragX > 0
                      ? 'left-5 bg-amber-400 text-slate-950'
                      : 'right-5 bg-slate-900/90 text-slate-100 border border-white/25'
                  }`}
                >
                  {swipeLabel}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 items-stretch">
                <div className="sm:col-span-5 aspect-[3/4] sm:aspect-auto sm:min-h-[400px] bg-[#0E1016] relative">
                  <PosterArtwork movie={currentMovie} />
                  <div
                    aria-hidden="true"
                    className="sm:hidden absolute inset-0 bg-gradient-to-t from-[#14161D] via-transparent to-transparent"
                  />
                </div>

                <div className="sm:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-6">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
                      <span className="font-medium text-amber-400">
                        {currentMovie.sourceLabel}
                      </span>
                      <span className="font-mono tabular-nums">
                        {safeIndex + 1} / {filteredMovies.length}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-50 leading-tight text-balance">
                        {currentMovie.title}
                      </h2>
                      <p className="text-sm text-slate-300 tabular-nums">
                        <span>{currentMovie.year}</span>
                        {currentMovie.runtimeMinutes && (
                          <>
                            <span className="mx-1.5 text-slate-500" aria-hidden="true">
                              ·
                            </span>
                            <span>{currentMovie.runtimeMinutes} min</span>
                          </>
                        )}
                        <span className="mx-1.5 text-slate-500" aria-hidden="true">
                          ·
                        </span>
                        <span>{currentMovie.genres.slice(0, 2).join(', ')}</span>
                        {currentMovie.rating && (
                          <>
                            <span className="mx-1.5 text-slate-500" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-amber-300 font-medium">
                              IMDb {currentMovie.rating.toFixed(1)}
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    <p className="text-sm sm:text-base text-slate-300 leading-relaxed line-clamp-5">
                      {currentMovie.overview}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onPlayMovie(currentMovie, false)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-slate-200 text-slate-950 text-xs font-semibold inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E50914] whitespace-nowrap shrink-0"
                      >
                        <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                        <span>Play In-App</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onPlayMovie(currentMovie, true)}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0"
                      >
                        <Server className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Servers</span>
                      </button>
                    </div>

                    {!isLinked && (
                      <button
                        type="button"
                        onClick={onRequireLogin}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#E50914] hover:bg-[#f41c27] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0"
                      >
                        <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Login Stremio</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Fire TV D-pad / Thumb-Zone Action Controls */}
            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                onClick={handleSkip}
                className="min-h-[54px] px-4 py-3 rounded-2xl bg-[#14161D] hover:bg-white/10 border border-white/15 text-slate-200 font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 active:scale-[0.98]"
              >
                <X className="w-5 h-5 text-slate-400" aria-hidden="true" />
                <span>Skip</span>
              </button>

              <button
                type="button"
                onClick={handleRollRandom}
                disabled={filteredMovies.length <= 1}
                className="min-h-[54px] px-4 py-3 rounded-2xl bg-[#14161D] hover:bg-white/10 border border-white/15 text-slate-100 font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-50 active:scale-[0.98]"
              >
                <Shuffle className="w-5 h-5 text-amber-400" aria-hidden="true" />
                <span>Roll Random</span>
              </button>

              <button
                type="button"
                onClick={handlePick}
                className="min-h-[54px] px-4 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 active:scale-[0.98]"
              >
                {isAlreadySaved ? (
                  <>
                    <BookmarkCheck className="w-5 h-5" aria-hidden="true" />
                    <span>Saved</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="w-5 h-5" aria-hidden="true" />
                    <span>Pick Movie</span>
                  </>
                )}
              </button>
            </div>

            {skippedIds.length > 0 && (
              <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                <span>{skippedIds.length} skipped this session</span>
                <button
                  type="button"
                  onClick={handleUndoSkip}
                  className="min-h-[36px] px-3 py-1 rounded-lg hover:bg-white/10 text-slate-300 inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Undo Last Skip</span>
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Up Next Queue & Saved Summary (16:9 TV & Desktop Presence) */}
          <aside className="lg:col-span-5 space-y-5">
            <div className="p-5 sm:p-6 rounded-3xl bg-[#14161D] border border-white/10 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-slate-100">
                  Up Next in Deck
                </h3>
                <span className="text-xs text-slate-400 tabular-nums">
                  {upNextMovies.length} queued
                </span>
              </div>

              {upNextMovies.length === 0 ? (
                <p className="text-sm text-slate-400">
                  Only one movie matches the current filter.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {upNextMovies.map(({movie, index}) => (
                    <button
                      key={movie.id}
                      type="button"
                      onClick={() => setActiveIndex(index)}
                      className="w-full min-h-[68px] p-2.5 rounded-2xl bg-[#0B0C10]/70 hover:bg-white/10 border border-white/10 flex items-center gap-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    >
                      <div className="w-11 h-14 rounded-xl overflow-hidden shrink-0 bg-[#0E1016]">
                        <PosterArtwork movie={movie} compact />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-sm text-slate-100 truncate">
                          {movie.title}
                        </p>
                        <p className="text-xs text-slate-400 truncate tabular-nums">
                          {movie.year}
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          {movie.genres[0]}
                          {movie.rating ? ` · ${movie.rating.toFixed(1)}` : ''}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="p-5 sm:p-6 rounded-3xl bg-[#14161D] border border-white/10 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-400">Saved on this Fire TV</p>
                <p className="mt-1 font-display text-2xl font-bold text-slate-50 tabular-nums">
                  {savedPicks.length}{' '}
                  <span className="text-sm font-sans font-normal text-slate-400">
                    {savedPicks.length === 1 ? 'movie picked' : 'movies picked'}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenWatchlist}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 whitespace-nowrap shrink-0"
              >
                Open Watchlist
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
