import type {MovieItem} from '../types';

export const CURATED_MOVIES: MovieItem[] = [
  {
    id: 'tt0816692',
    title: 'Orbital Drift',
    year: 2024,
    runtimeMinutes: 142,
    genres: ['Sci-Fi', 'Thriller'],
    rating: 8.4,
    overview:
      'A veteran systems engineer aboard a decaying low-orbit ring discovers a silent distress beacon hidden inside decades of telemetry.',
    poster: '/src/assets/images/poster_orbital_drift_1797447921369.jpg',
    source: 'curated',
    sourceLabel: 'Featured Pick',
    inStremioLibrary: false,
    accentTone: 'amber',
  },
  {
    id: 'tt1375666',
    title: 'Velvet Rain',
    year: 2023,
    runtimeMinutes: 118,
    genres: ['Crime', 'Drama', 'Mystery'],
    rating: 8.1,
    overview:
      'An insomniac night-shift archivist traces a missing reel of evidence through rain-soaked backstreets before dawn.',
    poster: '/src/assets/images/poster_velvet_rain_1797447923794.jpg',
    source: 'curated',
    sourceLabel: 'Featured Pick',
    inStremioLibrary: false,
    accentTone: 'amber',
  },
  {
    id: 'tt2582802',
    title: 'Solstice Valley',
    year: 2025,
    runtimeMinutes: 126,
    genres: ['Mystery', 'Drama'],
    rating: 7.9,
    overview:
      'Two estranged siblings reunite at a glass cliffside cabin overlooking a Norwegian fjord to settle a vanished cartographer’s estate.',
    poster: '/src/assets/images/poster_solstice_valley_1797447922690.jpg',
    source: 'curated',
    sourceLabel: 'Featured Pick',
    inStremioLibrary: false,
    accentTone: 'sky',
  },
  {
    id: 'tt1130884',
    title: 'The Clockwork Vault',
    year: 2024,
    runtimeMinutes: 114,
    genres: ['Thriller', 'Crime'],
    rating: 7.8,
    overview:
      'Four specialists have ninety minutes during a citywide blackout to swap an uninsurable timepiece inside a marble rotunda.',
    poster: '/src/assets/images/poster_clockwork_heist_1797447923531.jpg',
    source: 'curated',
    sourceLabel: 'Featured Pick',
    inStremioLibrary: false,
    accentTone: 'slate',
  },
  {
    id: 'tt1160419',
    title: 'Desert Mirage',
    year: 2022,
    runtimeMinutes: 151,
    genres: ['Adventure', 'Drama'],
    rating: 8.3,
    overview:
      'Crossing a shifting sea of ochre dunes, two surveyors follow ancient stone monoliths toward an uncharted subterranean river.',
    poster: '/src/assets/images/poster_desert_mirage_1797447924315.jpg',
    source: 'curated',
    sourceLabel: 'Featured Pick',
    inStremioLibrary: false,
    accentTone: 'amber',
  },
  {
    id: 'tt3783958',
    title: 'Midnight Encore',
    year: 2024,
    runtimeMinutes: 109,
    genres: ['Music', 'Drama'],
    rating: 8.2,
    overview:
      'On the closing weekend of a basement jazz club, a touring bassist and a local tenor saxophonist record one final live set.',
    poster: '/src/assets/images/poster_midnight_encore_1797447925965.jpg',
    source: 'curated',
    sourceLabel: 'Featured Pick',
    inStremioLibrary: false,
    accentTone: 'rose',
  },
  {
    id: 'tt6751668',
    title: 'Paper Lanterns',
    year: 2023,
    runtimeMinutes: 104,
    genres: ['Comedy', 'Drama'],
    rating: 7.7,
    overview:
      'A neighborhood print shop tries to save its lease by secretly printing festival broadsheets for rival street-food stalls.',
    source: 'curated',
    sourceLabel: 'Featured Pick',
    inStremioLibrary: false,
    accentTone: 'emerald',
  },
  {
    id: 'tt0245429',
    title: 'Glass Horizon',
    year: 2025,
    runtimeMinutes: 132,
    genres: ['Sci-Fi', 'Adventure'],
    rating: 8.0,
    overview:
      'When oceanic relay stations begin repeating signals from forty years in the future, a marine linguist boards a research vessel.',
    source: 'curated',
    sourceLabel: 'Featured Pick',
    inStremioLibrary: false,
    accentTone: 'sky',
  },
  {
    id: 'tt1700841',
    title: 'Fifth Floor West',
    year: 2021,
    runtimeMinutes: 98,
    genres: ['Comedy', 'Mystery'],
    rating: 7.5,
    overview:
      'After a snowed-in apartment building loses power, five neighbors hold an impromptu tribunal to find who took the last radiator key.',
    source: 'curated',
    sourceLabel: 'Featured Pick',
    inStremioLibrary: false,
    accentTone: 'amber',
  },
  {
    id: 'tt5074352',
    title: 'Iron Harbor',
    year: 2022,
    runtimeMinutes: 129,
    genres: ['Thriller', 'Adventure'],
    rating: 7.9,
    overview:
      'A tugboat captain navigating winter ice floes intercepts a drifted cargo vessel whose manifest does not match its hull number.',
    source: 'curated',
    sourceLabel: 'Featured Pick',
    inStremioLibrary: false,
    accentTone: 'slate',
  },
];

export function mergeMovieCatalogs(
  libraryMovies: MovieItem[],
  addonMovies: MovieItem[]
): MovieItem[] {
  const combined: MovieItem[] = [];
  const seen = new Set<string>();

  for (const list of [libraryMovies, addonMovies, CURATED_MOVIES]) {
    for (const item of list) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      combined.push(item);
    }
  }

  return combined;
}
