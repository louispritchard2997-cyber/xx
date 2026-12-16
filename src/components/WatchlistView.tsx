import {
  CheckCircle2,
  Clock,
  Film,
  Play,
  Server,
  Trash2,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import type {SavedPick} from '../types';
import {PosterArtwork} from './PosterArtwork';

interface WatchlistViewProps {
  savedPicks: SavedPick[];
  onPlayMovie: (movie: SavedPick, openServers?: boolean) => void;
  onToggleWatched: (movieId: string) => void;
  onRemovePick: (movieId: string) => void;
  onBackToPicker: () => void;
}

type WatchlistFilter = 'watchlist' | 'watched' | 'all';

function formatPickedDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export function WatchlistView({
  savedPicks,
  onPlayMovie,
  onToggleWatched,
  onRemovePick,
  onBackToPicker,
}: WatchlistViewProps) {
  const [filter, setFilter] = useState<WatchlistFilter>('watchlist');

  const counts = useMemo(() => {
    const watched = savedPicks.filter((p) => p.watched).length;
    return {
      all: savedPicks.length,
      watchlist: savedPicks.length - watched,
      watched,
    };
  }, [savedPicks]);

  const visiblePicks = useMemo(() => {
    if (filter === 'watchlist') return savedPicks.filter((p) => !p.watched);
    if (filter === 'watched') return savedPicks.filter((p) => p.watched);
    return savedPicks;
  }, [savedPicks, filter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-white/10">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-50 tracking-tight">
            Saved Picks & Watchlist
          </h1>
          <p className="text-sm text-slate-400">
            Stored locally on this Fire TV device. Mark titles watched or launch straight into Stremio.
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter saved picks"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#14161D] border border-white/10 self-start sm:self-auto"
        >
          {(
            [
              {id: 'watchlist', label: 'To Watch', count: counts.watchlist},
              {id: 'watched', label: 'Watched', count: counts.watched},
              {id: 'all', label: 'All History', count: counts.all},
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[42px] px-4 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                filter === tab.id
                  ? 'bg-amber-400 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>
      </div>

      {savedPicks.length === 0 ? (
        <div className="p-10 rounded-3xl bg-[#14161D] border border-white/10 text-center space-y-4">
          <Film className="w-10 h-10 text-amber-400 mx-auto" aria-hidden="true" />
          <h2 className="font-display text-xl font-semibold text-slate-100">
            No movies picked yet
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Swipe right or press Pick Movie in the Movie Picker to save films for tonight.
          </p>
          <button
            type="button"
            onClick={onBackToPicker}
            className="min-h-[48px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            Go to Movie Picker
          </button>
        </div>
      ) : visiblePicks.length === 0 ? (
        <div className="p-8 rounded-3xl bg-[#14161D] border border-white/10 text-center space-y-2">
          <p className="font-medium text-slate-200">
            {filter === 'watchlist'
              ? 'All saved picks have been watched.'
              : 'No movies marked as watched yet.'}
          </p>
          <p className="text-sm text-slate-400">
            Switch tabs above or pick more movies from the deck.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {visiblePicks.map((movie) => (
            <article
              key={movie.id}
              className="rounded-3xl bg-[#14161D] border border-white/10 overflow-hidden flex flex-col justify-between"
            >
              <div className="p-4 flex gap-4">
                <div className="w-24 h-36 rounded-2xl overflow-hidden shrink-0 bg-[#0E1016]">
                  <PosterArtwork movie={movie} compact />
                </div>

                <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-medium">
                      {movie.watched ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Watched</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-amber-300">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>In Watchlist</span>
                        </span>
                      )}
                      <span className="text-slate-500" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-400 tabular-nums">
                        Picked {formatPickedDate(movie.pickedAt)}
                      </span>
                    </div>

                    <h2 className="font-display text-lg font-bold text-slate-50 leading-snug line-clamp-2">
                      {movie.title}
                    </h2>

                    <p className="text-xs text-slate-400 tabular-nums">
                      <span>{movie.year}</span>
                      {movie.runtimeMinutes && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span>{movie.runtimeMinutes} min</span>
                        </>
                      )}
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span>{movie.genres[0]}</span>
                    </p>
                  </div>

                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {movie.overview}
                  </p>
                </div>
              </div>

              <div className="px-4 py-3 border-t border-white/10 bg-[#0B0C10]/40 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onPlayMovie(movie, false)}
                    aria-label={`Play ${movie.title}`}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-white hover:bg-slate-200 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E50914] whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    <span>Play</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onPlayMovie(movie, true)}
                    aria-label={`Select server for ${movie.title}`}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0"
                  >
                    <Server className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Servers</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleWatched(movie.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 whitespace-nowrap shrink-0 ${
                      movie.watched
                        ? 'bg-white/10 hover:bg-white/15 text-slate-200'
                        : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>{movie.watched ? 'Unwatch' : 'Watched'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onRemovePick(movie.id)}
                  aria-label={`Remove ${movie.title} from saved picks`}
                  className="min-h-[44px] min-w-[44px] rounded-xl text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
