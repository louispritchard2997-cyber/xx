import {Film} from 'lucide-react';
import {useState} from 'react';
import type {MovieItem} from '../types';

interface PosterArtworkProps {
  movie: Pick<MovieItem, 'title' | 'year' | 'genres' | 'poster' | 'accentTone'>;
  className?: string;
  compact?: boolean;
}

const TONE_GRADIENTS: Record<string, string> = {
  amber: 'from-amber-950/80 via-[#161922] to-[#0E1016]',
  sky: 'from-sky-950/80 via-[#151822] to-[#0E1016]',
  emerald: 'from-emerald-950/75 via-[#151821] to-[#0E1016]',
  rose: 'from-rose-950/75 via-[#161822] to-[#0E1016]',
  slate: 'from-slate-800/80 via-[#151821] to-[#0E1016]',
};

export function PosterArtwork({
  movie,
  className = '',
  compact = false,
}: PosterArtworkProps) {
  const [failed, setFailed] = useState(false);
  const gradient = TONE_GRADIENTS[movie.accentTone || 'amber'] || TONE_GRADIENTS.amber;

  if (movie.poster && !failed) {
    return (
      <img
        src={movie.poster}
        alt={`${movie.title} poster`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover ${className}`}
        loading="lazy"
      />
    );
  }

  return (
    <div
      className={`w-full h-full bg-gradient-to-br ${gradient} flex flex-col justify-between p-4 select-none relative overflow-hidden ${className}`}
      aria-label={`${movie.title} poster artwork`}
    >
      <svg
        className="absolute inset-0 w-full h-full opacity-15 pointer-events-none"
        viewBox="0 0 240 320"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="190" cy="70" r="95" stroke="currentColor" strokeWidth="1" />
        <circle cx="190" cy="70" r="60" stroke="currentColor" strokeWidth="0.75" />
        <line x1="20" y1="240" x2="220" y2="240" stroke="currentColor" strokeWidth="0.75" />
      </svg>

      <div className="relative z-10 flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
        <span>{movie.year}</span>
        <Film className="w-4 h-4 text-amber-400/80" aria-hidden="true" />
      </div>

      <div className="relative z-10 space-y-1">
        <p
          className={`font-display font-bold text-slate-100 leading-tight ${
            compact ? 'text-sm line-clamp-2' : 'text-2xl line-clamp-3'
          }`}
        >
          {movie.title}
        </p>
        {!compact && (
          <p className="text-xs text-slate-400">
            {movie.genres.slice(0, 2).join(' · ')}
          </p>
        )}
      </div>
    </div>
  );
}
