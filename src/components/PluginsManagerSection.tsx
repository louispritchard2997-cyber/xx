import {
  Check,
  Loader2,
  Plug,
  Plus,
  RefreshCw,
  Search,
  Server,
  Trash2,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState, type FormEvent} from 'react';
import {
  fetchPluginDirectory,
  inspectStremioPlugin,
} from '../services/stremioClient';
import type {CustomServerConfig, PluginDirectoryItem} from '../types';

interface PluginsManagerSectionProps {
  customServers: CustomServerConfig[];
  onAddCustomServer: (
    name: string,
    manifestUrl: string,
    capabilities?: {hasStreams?: boolean; hasMovieCatalog?: boolean}
  ) => void;
  onRemoveCustomServer: (id: string) => void;
}

type DirectoryFilter = 'all' | 'streams' | 'catalogs';

export function PluginsManagerSection({
  customServers,
  onAddCustomServer,
  onRemoveCustomServer,
}: PluginsManagerSectionProps) {
  const [pluginUrlInput, setPluginUrlInput] = useState('');
  const [inspecting, setInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [inspectSuccess, setInspectSuccess] = useState<string | null>(null);

  const [directory, setDirectory] = useState<PluginDirectoryItem[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(true);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<DirectoryFilter>('streams');
  const [searchTerm, setSearchTerm] = useState('');

  const loadDirectory = useCallback(async () => {
    setLoadingDirectory(true);
    setDirectoryError(null);
    try {
      const items = await fetchPluginDirectory();
      setDirectory(items);
    } catch (err) {
      setDirectoryError(
        err instanceof Error
          ? err.message
          : 'Could not load Stremio plugin directory.'
      );
    } finally {
      setLoadingDirectory(false);
    }
  }, []);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const connectedUrlMap = useMemo(() => {
    const map = new Map<string, CustomServerConfig>();
    for (const cs of customServers) {
      map.set(cs.manifestUrl.trim(), cs);
    }
    return map;
  }, [customServers]);

  const filteredDirectory = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return directory.filter((item) => {
      if (filterMode === 'streams' && !item.hasStreams) return false;
      if (filterMode === 'catalogs' && !item.hasMovieCatalog) return false;
      if (
        query &&
        !item.name.toLowerCase().includes(query) &&
        !item.description.toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });
  }, [directory, filterMode, searchTerm]);

  async function handleConnectUrl(e: FormEvent) {
    e.preventDefault();
    setInspectError(null);
    setInspectSuccess(null);

    const raw = pluginUrlInput.trim();
    if (!raw) {
      setInspectError('Paste a Stremio plugin URL ending in /manifest.json.');
      return;
    }

    setInspecting(true);
    try {
      const inspected = await inspectStremioPlugin(raw);
      onAddCustomServer(inspected.name, inspected.manifestUrl, {
        hasStreams: inspected.hasStreams,
        hasMovieCatalog: inspected.hasMovieCatalog,
      });
      setPluginUrlInput('');
      setInspectSuccess(
        `Connected ${inspected.name}${
          inspected.hasStreams
            ? ' — stream server ready in the in-app player.'
            : ' — catalog plugin added.'
        }`
      );
    } catch (err) {
      setInspectError(
        err instanceof Error
          ? err.message
          : 'Could not connect Stremio plugin.'
      );
    } finally {
      setInspecting(false);
    }
  }

  function handleToggleDirectoryPlugin(plugin: PluginDirectoryItem) {
    const existing = connectedUrlMap.get(plugin.manifestUrl);
    if (existing) {
      onRemoveCustomServer(existing.id);
    } else {
      onAddCustomServer(plugin.name, plugin.manifestUrl, {
        hasStreams: plugin.hasStreams,
        hasMovieCatalog: plugin.hasMovieCatalog,
      });
    }
  }

  function handleSelectAllVisible() {
    for (const plugin of filteredDirectory) {
      if (!connectedUrlMap.has(plugin.manifestUrl)) {
        onAddCustomServer(plugin.name, plugin.manifestUrl, {
          hasStreams: plugin.hasStreams,
          hasMovieCatalog: plugin.hasMovieCatalog,
        });
      }
    }
  }

  return (
    <section
      id="stremio-plugins-manager"
      aria-labelledby="plugins-manager-heading"
      className="space-y-6 pt-6 border-t border-white/10"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-sm font-medium text-amber-400">
            <Plug className="w-4 h-4" aria-hidden="true" />
            <span>Stremio Plugin Servers</span>
          </div>
          <h2
            id="plugins-manager-heading"
            className="font-display text-2xl sm:text-3xl font-bold text-slate-50 tracking-tight"
          >
            Connect Stremio Plugins & Pull Servers
          </h2>
          <p className="text-sm text-slate-400 max-w-2xl">
            Paste any Stremio addon manifest URL (supports both{' '}
            <span className="font-mono text-slate-300">https://</span> and{' '}
            <span className="font-mono text-slate-300">stremio://</span> links) or
            activate plugins from Stremio’s live directory to pull playback servers
            directly into the app.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto shrink-0">
          {filteredDirectory.length > 0 && (
            <button
              type="button"
              onClick={handleSelectAllVisible}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 whitespace-nowrap shrink-0"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>Select All Servers</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadDirectory()}
            disabled={loadingDirectory}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-4 h-4 ${loadingDirectory ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh Directory</span>
          </button>
        </div>
      </div>

      {/* Paste Custom Plugin Manifest URL */}
      <form
        onSubmit={handleConnectUrl}
        className="p-5 sm:p-6 rounded-2xl bg-[#14161D] border border-white/10 space-y-4"
      >
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="flex-1">
            <label htmlFor="custom-plugin-url" className="sr-only">
              Stremio plugin manifest URL
            </label>
            <input
              id="custom-plugin-url"
              type="text"
              value={pluginUrlInput}
              onChange={(e) => setPluginUrlInput(e.target.value)}
              placeholder="Paste stremio://... or https://.../manifest.json"
              className="w-full min-h-[48px] px-4 rounded-xl bg-[#0B0C10] border border-white/15 text-slate-100 placeholder:text-slate-500 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>
          <button
            type="submit"
            disabled={inspecting}
            className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#E50914] hover:bg-[#f41c27] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {inspecting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Inspecting Plugin...</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Connect Plugin Server</span>
              </>
            )}
          </button>
        </div>

        {inspectError && (
          <p role="alert" className="text-xs sm:text-sm text-rose-300">
            {inspectError}
          </p>
        )}
        {inspectSuccess && (
          <p role="status" className="text-xs sm:text-sm text-emerald-300">
            {inspectSuccess}
          </p>
        )}

        {customServers.length > 0 && (
          <div className="pt-3 border-t border-white/10 space-y-2.5">
            <p className="text-xs font-medium text-slate-400">
              Active Plugin Servers ({customServers.length})
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {customServers.map((srv) => (
                <div
                  key={srv.id}
                  className="px-4 py-3 rounded-xl bg-[#0B0C10] border border-white/10 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100 truncate flex items-center gap-2">
                      <Server
                        className="w-3.5 h-3.5 text-amber-400 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{srv.name}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 font-mono truncate">
                      {srv.manifestUrl}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveCustomServer(srv.id)}
                    aria-label={`Remove ${srv.name}`}
                    className="min-h-[38px] min-w-[38px] rounded-lg hover:bg-rose-500/15 text-slate-400 hover:text-rose-300 flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Live Stremio Plugin Directory */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                {id: 'streams', label: 'Stream Servers'},
                {id: 'catalogs', label: 'Movie Catalogs'},
                {id: 'all', label: 'All Plugins'},
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs sm:text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  filterMode === tab.id
                    ? 'bg-white text-slate-950 font-semibold'
                    : 'bg-[#14161D] border border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter Stremio plugins..."
              aria-label="Filter Stremio plugins"
              className="w-full min-h-[40px] pl-10 pr-3 rounded-xl bg-[#14161D] border border-white/10 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>
        </div>

        {loadingDirectory ? (
          <div className="p-8 rounded-2xl bg-[#14161D] border border-white/10 flex items-center justify-center gap-3 text-sm text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin text-amber-400" aria-hidden="true" />
            <span>Loading Stremio plugin directory...</span>
          </div>
        ) : directoryError ? (
          <div className="p-6 rounded-2xl bg-[#14161D] border border-rose-400/20 text-sm text-rose-200 flex items-center justify-between gap-4">
            <span>{directoryError}</span>
            <button
              type="button"
              onClick={() => void loadDirectory()}
              className="min-h-[40px] px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-semibold shrink-0"
            >
              Retry
            </button>
          </div>
        ) : filteredDirectory.length === 0 ? (
          <div className="p-6 rounded-2xl bg-[#14161D] border border-white/10 text-sm text-slate-400">
            No Stremio plugins matched that filter. Try switching to All Plugins or paste a manifest URL above.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredDirectory.slice(0, 24).map((plugin) => {
              const isConnected = connectedUrlMap.has(plugin.manifestUrl);
              const capabilities = [
                plugin.category === 'official' ? 'Official' : 'Community',
                plugin.hasStreams ? 'Stream Server' : null,
                plugin.hasMovieCatalog ? 'Movie Catalog' : null,
              ]
                .filter(Boolean)
                .join(' · ');

              return (
                <div
                  key={plugin.id + plugin.manifestUrl}
                  className="p-5 rounded-2xl bg-[#14161D] border border-white/10 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-semibold text-slate-100 truncate">
                          {plugin.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {capabilities}
                        </p>
                      </div>
                      {plugin.logo && (
                        <img
                          src={plugin.logo}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-contain bg-black/40 p-1 shrink-0"
                        />
                      )}
                    </div>
                    <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                      {plugin.description}
                    </p>
                    {plugin.configurable && (
                      <p className="text-[11px] text-amber-300/90">
                        Requires configuration for personalized feeds; or link your Stremio account if already installed.
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleDirectoryPlugin(plugin)}
                    className={`w-full min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      isConnected
                        ? 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 hover:bg-rose-500/15 hover:border-rose-400/40 hover:text-rose-200'
                        : 'bg-white/10 hover:bg-white/15 text-slate-100'
                    }`}
                  >
                    {isConnected ? (
                      <>
                        <Check className="w-4 h-4" aria-hidden="true" />
                        <span>Server Connected</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>Pull Servers from Plugin</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
