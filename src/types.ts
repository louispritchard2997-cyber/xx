export interface StremioUser {
  _id?: string;
  email?: string;
  fullname?: string;
  avatar?: string;
  dateRegistered?: string;
}

export interface AddonSummary {
  id: string;
  name: string;
  version: string;
  manifestUrl?: string;
  official?: boolean;
  hasMovieCatalog: boolean;
  hasStreams?: boolean;
}

export interface PluginDirectoryItem {
  id: string;
  name: string;
  description: string;
  version: string;
  logo?: string;
  manifestUrl: string;
  hasStreams: boolean;
  hasMovieCatalog: boolean;
  configurable?: boolean;
  category?: 'official' | 'community';
}

export interface MovieItem {
  id: string;
  title: string;
  year: number;
  runtimeMinutes?: number;
  genres: string[];
  rating?: number;
  overview: string;
  poster?: string;
  backdrop?: string;
  logo?: string;
  cast?: string[];
  director?: string[];
  source: 'library' | 'addon' | 'curated';
  sourceLabel: string;
  inStremioLibrary: boolean;
  accentTone?: 'amber' | 'slate' | 'emerald' | 'rose' | 'sky';
}

export interface CatalogRow {
  id: string;
  title: string;
  movies: MovieItem[];
}

export interface StreamOption {
  id: string;
  serverId: string;
  serverName: string;
  label: string;
  detail: string;
  quality?: string;
  kind: 'direct' | 'youtube' | 'torrent' | 'external';
  url?: string;
  ytId?: string;
  infoHash?: string;
  fileIdx?: number;
}

export interface ServerSource {
  serverId: string;
  serverName: string;
  kind: 'addon' | 'trailer';
  sourceOrigin?: 'account' | 'custom' | 'trailer';
  streams: StreamOption[];
  error?: string;
}

export interface CustomServerConfig {
  id: string;
  name: string;
  manifestUrl: string;
  hasStreams?: boolean;
  hasMovieCatalog?: boolean;
}

export interface SavedPick extends MovieItem {
  pickedAt: string;
  watched: boolean;
  watchedAt?: string;
}

export type AppTab = 'home' | 'picker' | 'search' | 'watchlist' | 'account';
