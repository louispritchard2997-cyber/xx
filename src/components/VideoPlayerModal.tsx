import Hls from 'hls.js';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Loader2,
  LogIn,
  Maximize,
  Pause,
  Play,
  Plug,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Server,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState, type FormEvent} from 'react';
import {
  fetchMovieStreams,
  inspectStremioPlugin,
} from '../services/stremioClient';
import type {
  CustomServerConfig,
  MovieItem,
  ServerSource,
  StreamOption,
} from '../types';

interface VideoPlayerModalProps {
  movie: MovieItem;
  isLinked: boolean;
  authKey: string | null;
  customServers: CustomServerConfig[];
  streamingServerUrl: string;
  initialStream?: StreamOption | null;
  openServerDrawerInitially?: boolean;
  onAddCustomServer: (
    name: string,
    manifestUrl: string,
    capabilities?: {hasStreams?: boolean; hasMovieCatalog?: boolean}
  ) => void;
  onRemoveCustomServer: (id: string) => void;
  onUpdateStreamingServerUrl: (url: string) => void;
  onRequireLogin: () => void;
  onManagePlugins: () => void;
  onClose: () => void;
}

function formatVideoTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function VideoPlayerModal({
  movie,
  isLinked,
  authKey,
  customServers,
  streamingServerUrl,
  initialStream = null,
  openServerDrawerInitially = false,
  onAddCustomServer,
  onRemoveCustomServer,
  onUpdateStreamingServerUrl,
  onRequireLogin,
  onManagePlugins,
  onClose,
}: VideoPlayerModalProps) {
  const [servers, setServers] = useState<ServerSource[]>([]);
  const [loadingServers, setLoadingServers] = useState(true);
  const [serverError, setServerError] = useState<string | null>(null);
  const [selectedServerId, setSelectedServerId] = useState<string>('all');
  const [selectedStream, setSelectedStream] = useState<StreamOption | null>(
    initialStream
  );
  const [showServerDrawer, setShowServerDrawer] = useState(
    openServerDrawerInitially
  );

  // Add custom addon server form
  const [showAddServer, setShowAddServer] = useState(false);
  const [newServerName, setNewServerName] = useState('');
  const [newServerUrl, setNewServerUrl] = useState('');
  const [addingServer, setAddingServer] = useState(false);
  const [addServerError, setAddServerError] = useState<string | null>(null);
  const [localEngineInput, setLocalEngineInput] = useState(streamingServerUrl);

  // HTML5 / HLS Video player state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [useTorrentEngine, setUseTorrentEngine] = useState(false);

  const loadServers = useCallback(async () => {
    setLoadingServers(true);
    setServerError(null);
    try {
      const result = await fetchMovieStreams(movie.id, customServers, authKey);
      setServers(result);

      if (initialStream) {
        setSelectedServerId(initialStream.serverId);
      } else {
        setSelectedServerId('all');
        setSelectedStream(null);
      }
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Unable to reach movie servers.'
      );
    } finally {
      setLoadingServers(false);
    }
  }, [movie.id, customServers, authKey, initialStream]);

  useEffect(() => {
    void loadServers();
  }, [loadServers]);

  const activeServer = useMemo(
    () =>
      selectedServerId === 'all'
        ? null
        : servers.find((s) => s.serverId === selectedServerId) || null,
    [servers, selectedServerId]
  );

  const totalStreamsCount = useMemo(
    () => servers.reduce((acc, s) => acc + s.streams.length, 0),
    [servers]
  );

  const displayedStreams = useMemo(() => {
    if (selectedServerId === 'all') {
      return servers.flatMap((s) => s.streams);
    }
    return activeServer ? activeServer.streams : [];
  }, [selectedServerId, servers, activeServer]);

  const playableVideoUrl = useMemo(() => {
    if (!selectedStream) return null;
    if (selectedStream.kind === 'direct' && selectedStream.url) {
      return selectedStream.url;
    }
    if (
      selectedStream.kind === 'torrent' &&
      useTorrentEngine &&
      selectedStream.infoHash &&
      streamingServerUrl.trim()
    ) {
      const base = streamingServerUrl.trim().replace(/\/$/, '');
      const idx = selectedStream.fileIdx ?? 0;
      return `${base}/${selectedStream.infoHash}/${idx}`;
    }
    return null;
  }, [selectedStream, useTorrentEngine, streamingServerUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !playableVideoUrl) return;
    setVideoError(null);
    setCurrentTime(0);
    setDuration(0);

    let hls: Hls | null = null;
    const isHls = /\.m3u8(\?|$)/i.test(playableVideoUrl);

    if (isHls && Hls.isSupported()) {
      hls = new Hls({enableWorker: true});
      hls.loadSource(playableVideoUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        void video.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (data.fatal) {
          setVideoError(
            'Stream failed to load on this server. Select another server to continue playing in-app.'
          );
        }
      });
    } else {
      video.src = playableVideoUrl;
      void video.play().catch(() => {});
    }

    return () => {
      if (hls) hls.destroy();
    };
  }, [playableVideoUrl]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      const video = videoRef.current;
      if (!video || !playableVideoUrl) return;
      if (e.key === ' ') {
        e.preventDefault();
        if (video.paused) void video.play();
        else video.pause();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        video.currentTime = Math.max(0, video.currentTime - 10);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        video.currentTime = Math.min(video.duration || 0, video.currentTime + 10);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, playableVideoUrl]);

  function handleSelectServer(srv: ServerSource) {
    setSelectedServerId(srv.serverId);
    setUseTorrentEngine(false);
    setVideoError(null);
    if (srv.streams.length > 0) {
      const preferred =
        srv.streams.find((s) => s.kind === 'direct') || srv.streams[0];
      setSelectedStream(preferred);
    } else {
      setSelectedStream(null);
    }
  }

  function handleSelectStream(stream: StreamOption) {
    setUseTorrentEngine(false);
    setVideoError(null);
    setSelectedStream(stream);
  }

  async function handleAddServerSubmit(e: FormEvent) {
    e.preventDefault();
    setAddServerError(null);
    const trimmedUrl = newServerUrl.trim();
    if (!trimmedUrl) {
      setAddServerError(
        'Enter an HTTPS or stremio:// plugin manifest URL ending in /manifest.json.'
      );
      return;
    }

    setAddingServer(true);
    try {
      const inspected = await inspectStremioPlugin(trimmedUrl);
      onAddCustomServer(
        newServerName.trim() || inspected.name,
        inspected.manifestUrl,
        {
          hasStreams: inspected.hasStreams,
          hasMovieCatalog: inspected.hasMovieCatalog,
        }
      );
      setNewServerName('');
      setNewServerUrl('');
      setShowAddServer(false);
    } catch (err) {
      setAddServerError(
        err instanceof Error ? err.message : 'Enter a valid plugin manifest URL.'
      );
    } finally {
      setAddingServer(false);
    }
  }

  function togglePlayPause() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play();
    else video.pause();
  }

  function toggleMute() {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  }

  function toggleFullscreen() {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void el.requestFullscreen?.();
    }
  }

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Playing ${movie.title}`}
      className="fixed inset-0 z-50 bg-[#050608] text-slate-100 flex flex-col"
    >
      {/* Top Player Bar */}
      <div className="h-16 px-4 sm:px-8 border-b border-white/10 bg-[#0B0C10]/90 backdrop-blur-md flex items-center justify-between gap-4 shrink-0">
        <div className="min-w-0">
          <p className="font-display text-lg sm:text-xl font-bold text-slate-50 truncate">
            {movie.title}
          </p>
          <p className="text-xs text-slate-400 truncate">
            <span>
              Server:{' '}
              {selectedStream?.serverName || activeServer?.serverName || 'Selecting...'}
            </span>
            {selectedStream?.label && (
              <>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>{selectedStream.label}</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {!isLinked && (
            <button
              type="button"
              onClick={onRequireLogin}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-slate-200 text-slate-950 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E50914] whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Login with Stremio</span>
              <span className="sm:hidden">Login</span>
            </button>
          )}

          {selectedStream && (
            <button
              type="button"
              onClick={() => {
                setSelectedStream(null);
                setVideoError(null);
                setUseTorrentEngine(false);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0"
            >
              <span>All Streams</span>
            </button>
          )}

          {selectedStream && (
            <button
              type="button"
              onClick={() => setShowServerDrawer((prev) => !prev)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0 ${
                showServerDrawer
                  ? 'bg-[#E50914] text-white'
                  : 'bg-white/10 hover:bg-white/15 text-slate-100'
              }`}
            >
              <Server className="w-4 h-4" aria-hidden="true" />
              <span>Servers ({servers.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close player"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-100 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Theater Viewport + Inbuilt Server Selector Drawer */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Video / Embed Stage */}
        <div className="flex-1 min-h-0 relative bg-black flex flex-col items-center justify-center">
          {loadingServers ? (
            <div className="flex flex-col items-center gap-3 text-slate-300 p-8 text-center">
              <Loader2 className="w-9 h-9 animate-spin text-[#E50914]" aria-hidden="true" />
              <p className="text-sm font-medium">
                Loading movie servers & streams...
              </p>
            </div>
          ) : serverError ? (
            <div className="max-w-md p-6 rounded-2xl bg-[#14161D] border border-white/10 text-center space-y-4">
              <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" aria-hidden="true" />
              <p className="text-sm text-slate-200">{serverError}</p>
              <button
                type="button"
                onClick={() => void loadServers()}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#E50914] text-white text-sm font-semibold"
              >
                Retry Servers
              </button>
            </div>
          ) : playableVideoUrl ? (
            <div className="w-full h-full flex flex-col justify-between relative">
              <video
                ref={videoRef}
                className="w-full h-full max-h-[calc(100vh-140px)] object-contain bg-black"
                playsInline
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onDurationChange={(e) => setDuration(e.currentTarget.duration)}
                onError={() =>
                  setVideoError(
                    'This stream format could not play from this server. Choose another stream or server.'
                  )
                }
              />

              {videoError && (
                <div className="absolute inset-x-6 top-6 p-4 rounded-xl bg-[#14161D]/95 border border-rose-400/40 text-sm text-rose-200 flex items-center justify-between gap-4">
                  <span>{videoError}</span>
                  <button
                    type="button"
                    onClick={() => setShowServerDrawer(true)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#E50914] text-white text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    Switch Server
                  </button>
                </div>
              )}

              {/* Custom Fire TV Player Controls */}
              <div className="px-4 sm:px-8 py-4 bg-gradient-to-t from-black via-black/90 to-transparent space-y-3">
                <input
                  type="range"
                  aria-label="Seek video timeline"
                  min={0}
                  max={duration || 100}
                  value={currentTime}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    if (videoRef.current) videoRef.current.currentTime = next;
                    setCurrentTime(next);
                  }}
                  className="w-full accent-[#E50914] h-1.5 cursor-pointer"
                />

                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2 sm:gap-3">
                    <button
                      type="button"
                      onClick={togglePlayPause}
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-white text-slate-950 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E50914]"
                    >
                      {isPlaying ? (
                        <Pause className="w-5 h-5" aria-hidden="true" />
                      ) : (
                        <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (videoRef.current) {
                          videoRef.current.currentTime = Math.max(
                            0,
                            videoRef.current.currentTime - 10
                          );
                        }
                      }}
                      aria-label="Rewind 10 seconds"
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (videoRef.current) {
                          videoRef.current.currentTime = Math.min(
                            videoRef.current.duration || 0,
                            videoRef.current.currentTime + 10
                          );
                        }
                      }}
                      aria-label="Forward 10 seconds"
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <RotateCw className="w-4 h-4" aria-hidden="true" />
                    </button>

                    <span className="text-xs sm:text-sm font-mono text-slate-300 tabular-nums ml-2">
                      {formatVideoTime(currentTime)} / {formatVideoTime(duration)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleMute}
                      aria-label={isMuted ? 'Unmute' : 'Mute'}
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      {isMuted ? (
                        <VolumeX className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      aria-label="Toggle fullscreen"
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <Maximize className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : selectedStream?.kind === 'youtube' && selectedStream.ytId ? (
            <div className="w-full h-full flex items-center justify-center p-2 sm:p-6">
              <div className="w-full max-w-5xl aspect-video rounded-2xl overflow-hidden bg-black border border-white/10 shadow-2xl">
                <iframe
                  title={`${movie.title} — ${selectedStream.label}`}
                  src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(
                    selectedStream.ytId
                  )}?autoplay=1&rel=0&modestbranding=1`}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  className="w-full h-full"
                />
              </div>
            </div>
          ) : selectedStream?.kind === 'torrent' ? (
            <div className="max-w-lg p-6 sm:p-8 rounded-3xl bg-[#14161D] border border-white/15 space-y-5 text-center mx-4">
              <Server className="w-10 h-10 text-[#E50914] mx-auto" aria-hidden="true" />
              <div className="space-y-2">
                <h2 className="font-display text-xl font-bold text-slate-50">
                  {selectedStream.label}
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {selectedStream.detail}
                </p>
                <p className="text-xs font-mono text-slate-500 break-all">
                  infoHash: {selectedStream.infoHash}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setUseTorrentEngine(true)}
                  className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#E50914] hover:bg-[#f41c27] text-white font-semibold text-sm inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>Play In-App Now</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowServerDrawer(true)}
                  className="min-h-[48px] px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 font-medium text-sm inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Server className="w-4 h-4" aria-hidden="true" />
                  <span>Configure Server</span>
                </button>
              </div>

              <p className="text-xs text-slate-400">
                Streams inside the in-app player via your configured streaming server ({streamingServerUrl}).
              </p>
            </div>
          ) : selectedStream?.kind === 'external' && selectedStream.url ? (
            <div className="max-w-md p-6 rounded-3xl bg-[#14161D] border border-white/15 text-center space-y-4 mx-4">
              <p className="font-display text-lg font-semibold text-slate-100">
                {selectedStream.label}
              </p>
              <p className="text-sm text-slate-400">{selectedStream.detail}</p>
              <a
                href={selectedStream.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] px-5 py-2.5 rounded-xl bg-white text-slate-950 font-semibold text-sm inline-flex items-center gap-2"
              >
                <span>Open Stream Source</span>
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>
          ) : (
            <div className="w-full h-full overflow-y-auto px-4 sm:px-8 py-6">
              <div className="max-w-5xl mx-auto space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-white/10">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-amber-400">
                      Select Stream Before Playing
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-50">
                      Choose a Server & Stream
                    </h2>
                    <p className="text-sm text-slate-400">
                      {servers.length} {servers.length === 1 ? 'server' : 'servers'} ·{' '}
                      {totalStreamsCount} {totalStreamsCount === 1 ? 'stream' : 'streams'} found for{' '}
                      <span className="text-slate-200 font-medium">{movie.title}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void loadServers()}
                      disabled={loadingServers}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-medium inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${loadingServers ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>Refresh</span>
                    </button>
                    <button
                      type="button"
                      onClick={onManagePlugins}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-medium inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <Plug className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Manage Plugins</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddServer((prev) => !prev)}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-medium inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Add Plugin URL</span>
                    </button>
                  </div>
                </div>

                {showAddServer && (
                  <form
                    onSubmit={handleAddServerSubmit}
                    className="p-5 rounded-2xl bg-[#14161D] border border-white/15 space-y-3"
                  >
                    <p className="text-xs font-medium text-slate-200">
                      Connect a Stremio plugin manifest URL
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={newServerName}
                        onChange={(e) => setNewServerName(e.target.value)}
                        placeholder="Optional label (auto-detected)"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0C10] border border-white/15 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#E50914]"
                      />
                      <input
                        type="text"
                        value={newServerUrl}
                        onChange={(e) => setNewServerUrl(e.target.value)}
                        placeholder="stremio://... or https://.../manifest.json"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0C10] border border-white/15 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#E50914]"
                      />
                    </div>
                    {addServerError && (
                      <p className="text-xs text-rose-300">{addServerError}</p>
                    )}
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddServer(false)}
                        className="min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={addingServer}
                        className="min-h-[40px] px-5 py-1.5 rounded-lg bg-[#E50914] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        {addingServer && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        )}
                        <span>{addingServer ? 'Inspecting...' : 'Connect Server'}</span>
                      </button>
                    </div>
                  </form>
                )}

                {!isLinked && (
                  <div className="p-4 rounded-2xl bg-[#14161D] border border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <p className="text-sm text-slate-300">
                      Login with your Stremio account to automatically pull streams from your installed Stremio plugins.
                    </p>
                    <button
                      type="button"
                      onClick={onRequireLogin}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-white hover:bg-slate-200 text-slate-950 text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
                    >
                      <LogIn className="w-4 h-4" aria-hidden="true" />
                      <span>Login with Stremio</span>
                    </button>
                  </div>
                )}

                {/* Server Filter Tabs */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedServerId('all')}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      selectedServerId === 'all'
                        ? 'bg-[#E50914] text-white font-semibold'
                        : 'bg-[#14161D] border border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    All Servers ({totalStreamsCount})
                  </button>
                  {servers.map((srv) => {
                    const originTag =
                      srv.sourceOrigin === 'account'
                        ? 'Account'
                        : srv.sourceOrigin === 'custom'
                          ? 'Plugin'
                          : 'Trailers';
                    return (
                      <button
                        key={srv.serverId}
                        type="button"
                        onClick={() => setSelectedServerId(srv.serverId)}
                        className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                          selectedServerId === srv.serverId
                            ? 'bg-[#E50914] text-white font-semibold'
                            : 'bg-[#14161D] border border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {srv.serverName} · {originTag} (
                        {srv.error ? 'Offline' : srv.streams.length})
                      </button>
                    );
                  })}
                </div>

                {/* Clickable Stream Options Grid */}
                {displayedStreams.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-[#14161D] border border-white/10 text-center space-y-3">
                    <p className="font-display text-lg font-semibold text-slate-100">
                      {activeServer?.error || 'No streams returned for this server'}
                    </p>
                    <p className="text-sm text-slate-400">
                      Switch back to All Servers, sync your Stremio account plugins, or connect a stream plugin from the directory.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pb-6">
                    {displayedStreams.map((stream) => {
                      const typeLabel =
                        stream.kind === 'direct'
                          ? 'Direct Video'
                          : stream.kind === 'youtube'
                            ? 'Trailer Embed'
                            : stream.kind === 'torrent'
                              ? 'Torrent Stream'
                              : 'External Source';
                      return (
                        <button
                          key={stream.id}
                          type="button"
                          onClick={() => handleSelectStream(stream)}
                          className="min-h-[76px] p-4 rounded-2xl bg-[#14161D] hover:bg-white/10 border border-white/10 hover:border-white/30 flex items-center justify-between gap-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E50914]"
                        >
                          <div className="min-w-0 space-y-1">
                            <p className="text-sm sm:text-base font-semibold text-slate-50 truncate">
                              {stream.serverName} · {stream.label}
                            </p>
                            <p className="text-xs text-slate-400 truncate">
                              {typeLabel}
                              {stream.quality ? ` · ${stream.quality}` : ''}
                              {stream.detail ? ` · ${stream.detail}` : ''}
                            </p>
                          </div>
                          <span className="min-h-[40px] min-w-[40px] rounded-xl bg-white text-slate-950 flex items-center justify-center shrink-0">
                            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Inbuilt Server & Stream Selector Drawer (shown while playing) */}
        {selectedStream && showServerDrawer && (
          <aside
            aria-label="Inbuilt Server Selector"
            className="w-full lg:w-[400px] border-t lg:border-t-0 lg:border-l border-white/10 bg-[#0E1016] flex flex-col max-h-[52vh] lg:max-h-full overflow-y-auto p-5 space-y-5 shrink-0"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-slate-50 flex items-center gap-2">
                <Server className="w-4 h-4 text-[#E50914]" aria-hidden="true" />
                <span>Server Selector</span>
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void loadServers()}
                  disabled={loadingServers}
                  aria-label="Refresh servers"
                  className="min-h-[38px] min-w-[38px] rounded-lg bg-white/10 hover:bg-white/15 text-slate-100 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loadingServers ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  onClick={onManagePlugins}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-medium inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Plug className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Plugins</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddServer((prev) => !prev)}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-medium inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>URL</span>
                </button>
              </div>
            </div>

            {!isLinked && (
              <div className="p-4 rounded-2xl bg-[#14161D] border border-white/15 space-y-2.5">
                <p className="text-xs text-slate-300 leading-relaxed">
                  Login with Stremio to pull servers from your installed plugins, or add a Stremio plugin from the directory.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onRequireLogin}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-white hover:bg-slate-200 text-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Login Stremio</span>
                  </button>
                  <button
                    type="button"
                    onClick={onManagePlugins}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Plug className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Browse Plugins</span>
                  </button>
                </div>
              </div>
            )}

            {showAddServer && (
              <form
                onSubmit={handleAddServerSubmit}
                className="p-4 rounded-2xl bg-[#14161D] border border-white/15 space-y-3"
              >
                <p className="text-xs font-medium text-slate-200">
                  Connect a Stremio plugin manifest URL
                </p>
                <input
                  type="text"
                  value={newServerName}
                  onChange={(e) => setNewServerName(e.target.value)}
                  placeholder="Optional custom label (auto-detected)"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0C10] border border-white/15 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#E50914]"
                />
                <input
                  type="text"
                  value={newServerUrl}
                  onChange={(e) => setNewServerUrl(e.target.value)}
                  placeholder="stremio://... or https://.../manifest.json"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0C10] border border-white/15 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#E50914]"
                />
                {addServerError && (
                  <p className="text-xs text-rose-300">{addServerError}</p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddServer(false)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addingServer}
                    className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#E50914] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {addingServer && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    )}
                    <span>{addingServer ? 'Inspecting...' : 'Connect Server'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Server Tabs */}
            <div className="space-y-2">
              <p className="text-xs text-slate-400">
                Available Servers ({servers.length})
              </p>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedServerId('all')}
                  className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    selectedServerId === 'all'
                      ? 'bg-[#E50914]/15 border-[#E50914] text-white'
                      : 'bg-[#14161D] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">All Servers</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      All connected plugins & trailers
                    </p>
                  </div>
                  <span className="text-xs text-slate-400 tabular-nums shrink-0">
                    {totalStreamsCount} {totalStreamsCount === 1 ? 'stream' : 'streams'}
                  </span>
                </button>

                {servers.map((srv) => {
                  const isActive = selectedServerId === srv.serverId;
                  const originLabel =
                    srv.sourceOrigin === 'account'
                      ? 'Stremio Account'
                      : srv.sourceOrigin === 'custom'
                        ? 'Custom Plugin'
                        : 'Trailers';
                  return (
                    <button
                      key={srv.serverId}
                      type="button"
                      onClick={() => handleSelectServer(srv)}
                      className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                        isActive
                          ? 'bg-[#E50914]/15 border-[#E50914] text-white'
                          : 'bg-[#14161D] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">
                          {srv.serverName}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {originLabel}
                        </p>
                      </div>
                      <span className="text-xs text-slate-400 tabular-nums shrink-0">
                        {srv.error
                          ? 'Offline'
                          : `${srv.streams.length} ${
                              srv.streams.length === 1 ? 'stream' : 'streams'
                            }`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Streams on All or Selected Server */}
            <div className="space-y-2">
              <p className="text-xs text-slate-400">
                {selectedServerId === 'all'
                  ? `All Streams Across Servers (${displayedStreams.length})`
                  : `Streams from ${activeServer?.serverName || 'Server'}`}
              </p>
              {displayedStreams.length === 0 ? (
                <p className="p-3.5 rounded-xl bg-[#14161D] border border-white/10 text-xs text-slate-400">
                  {activeServer?.error ||
                    'No streams returned for this title on this selection.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {displayedStreams.map((stream) => {
                    const active = selectedStream?.id === stream.id;
                    return (
                      <button
                        key={stream.id}
                        type="button"
                        onClick={() => handleSelectStream(stream)}
                        className={`w-full p-3 rounded-xl border text-left space-y-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                          active
                            ? 'bg-white text-slate-950 border-white'
                            : 'bg-[#14161D] text-slate-200 border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold truncate inline-flex items-center gap-1.5">
                            {active && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
                            <span className="truncate">
                              {selectedServerId === 'all'
                                ? `${stream.serverName} · ${stream.label}`
                                : stream.label}
                            </span>
                          </span>
                          {stream.quality && (
                            <span
                              className={`text-xs font-mono tabular-nums shrink-0 ${
                                active ? 'text-slate-700' : 'text-slate-400'
                              }`}
                            >
                              {stream.quality}
                            </span>
                          )}
                        </div>
                        <p
                          className={`text-xs truncate ${
                            active ? 'text-slate-700' : 'text-slate-400'
                          }`}
                        >
                          {stream.detail}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Custom Addons & Local Streaming Server Settings */}
            <div className="pt-3 border-t border-white/10 space-y-3">
              {customServers.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs text-slate-400">Saved Custom Addons</p>
                  {customServers.map((cs) => (
                    <div
                      key={cs.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#14161D] border border-white/10 text-xs"
                    >
                      <span className="truncate text-slate-200">{cs.name}</span>
                      <button
                        type="button"
                        onClick={() => onRemoveCustomServer(cs.id)}
                        aria-label={`Remove ${cs.name}`}
                        className="p-1 text-slate-400 hover:text-rose-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="stremio-streaming-server-input"
                  className="block text-xs text-slate-400"
                >
                  Fire TV / Local Streaming Server URL
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="stremio-streaming-server-input"
                    type="url"
                    value={localEngineInput}
                    onChange={(e) => setLocalEngineInput(e.target.value)}
                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#14161D] border border-white/15 text-xs font-mono text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#E50914]"
                  />
                  <button
                    type="button"
                    onClick={() => onUpdateStreamingServerUrl(localEngineInput)}
                    className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-100"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
