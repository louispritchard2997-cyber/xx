import {Loader2, Play, Search, X} from 'lucide-react';
import {useEffect, useState} from 'react';
import {searchPublicMovies} from '../services/stremioClient';
import type {MovieItem} from '../types';
import {PosterArtwork} from './PosterArtwork';

interface SearchViewProps {
  libraryMovies: MovieItem[];
  onPlayMovie: (movie: MovieItem) => void;
  onOpenDetail: (movie: MovieItem) => void;
}

const QUICK_SEARCH_GENRES = [
  'Action',
  'Sci-Fi',
  'Thriller',
  'Comedy',
  'Drama',
  'Mystery',
  'Horror',
  'Animation',
];

export function SearchView({
  libraryMovies,
  onPlayMovie,
  onOpenDetail,
}: SearchViewProps) {
  const [query, setQuery] = useState('');
  const [activeGenre, setActiveGenre] = useState<string>('');
  const [results, setResults] = useState<MovieItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed && !activeGenre) {
      setResults([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const live = await searchPublicMovies(trimmed, activeGenre);
        if (cancelled) return;
        const localMatches = trimmed
          ? libraryMovies.filter((m) =>
              m.title.toLowerCase().includes(trimmed.toLowerCase())
            )
          : [];
        const seen = new Set(localMatches.map((m) => m.id));
        const merged = [
          ...localMatches,
          ...live.filter((m) => !seen.has(m.id)),
        ];
        setResults(merged);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, activeGenre, libraryMovies]);

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-50 tracking-tight">
          Search Live Movie Database
        </h1>

        <div className="relative max-w-2xl">
          <Search
            className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (e.target.value.trim()) setActiveGenre('');
            }}
            placeholder="Search movies by title on Cinemeta & your Stremio library..."
            className="w-full min-h-[52px] pl-12 pr-12 rounded-2xl bg-[#14161D] border border-white/15 text-slate-100 placeholder:text-slate-500 text-base focus:outline-none focus:ring-2 focus:ring-[#E50914]"
          />
          {(query || activeGenre) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setActiveGenre('');
              }}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {QUICK_SEARCH_GENRES.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => {
                setQuery('');
                setActiveGenre((prev) => (prev === g ? '' : g));
              }}
              className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs sm:text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                activeGenre === g
                  ? 'bg-[#E50914] text-white font-semibold'
                  : 'bg-[#14161D] text-slate-300 border border-white/10 hover:border-white/30'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-16 flex flex-col items-center gap-3 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-[#E50914]" aria-hidden="true" />
          <p className="text-sm">Searching live Cinemeta movie catalog...</p>
        </div>
      ) : !query.trim() && !activeGenre ? (
        <div className="p-8 rounded-3xl bg-[#14161D] border border-white/10 text-center space-y-2">
          <p className="font-display text-lg font-semibold text-slate-100">
            Type a movie title or select a genre above
          </p>
          <p className="text-sm text-slate-400">
            Searches live IMDb-linked movie catalogs from Stremio Cinemeta and your connected library.
          </p>
        </div>
      ) : results.length === 0 ? (
        <div className="p-8 rounded-3xl bg-[#14161D] border border-white/10 text-center space-y-2">
          <p className="font-display text-lg font-semibold text-slate-100">
            No matching movies found
          </p>
          <p className="text-sm text-slate-400">
            Try another title or clear filters to browse live trending movies.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4">
          {results.map((movie) => (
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
                <button
                  type="button"
                  onClick={() => onPlayMovie(movie)}
                  aria-label={`Play ${movie.title}`}
                  className="absolute bottom-2.5 right-2.5 min-h-[36px] min-w-[36px] rounded-lg bg-white text-slate-950 flex items-center justify-center opacity-0 group-hover/card:opacity-100 group-focus-within/card:opacity-100 transition-opacity shadow-md"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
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
      )}
    </div>
  );
}
