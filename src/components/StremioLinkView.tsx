import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  KeyRound,
  Loader2,
  LogOut,
  QrCode,
  RefreshCw,
  Tv,
} from 'lucide-react';
import QRCode from 'qrcode';
import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {
  createStremioQrLink,
  loginWithStremioCredentials,
  pollStremioQrLink,
} from '../services/stremioClient';
import type {
  AddonSummary,
  CustomServerConfig,
  StremioUser,
} from '../types';
import {PluginsManagerSection} from './PluginsManagerSection';

interface StremioLinkViewProps {
  user: StremioUser | null;
  addons: AddonSummary[];
  customServers: CustomServerConfig[];
  libraryCount: number;
  addonMoviesCount: number;
  syncingData: boolean;
  syncError: string | null;
  onAuthenticated: (user: StremioUser, authKey?: string) => void;
  onSyncAccountData: () => void;
  onDisconnect: () => Promise<void>;
  onContinueToPicker: () => void;
  onAddCustomServer: (
    name: string,
    manifestUrl: string,
    capabilities?: {hasStreams?: boolean; hasMovieCatalog?: boolean}
  ) => void;
  onRemoveCustomServer: (id: string) => void;
}

export function StremioLinkView({
  user,
  addons,
  customServers,
  libraryCount,
  addonMoviesCount,
  syncingData,
  syncError,
  onAuthenticated,
  onSyncAccountData,
  onDisconnect,
  onContinueToPicker,
  onAddCustomServer,
  onRemoveCustomServer,
}: StremioLinkViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [qrCodeValue, setQrCodeValue] = useState<string>('');
  const [qrLinkUrl, setQrLinkUrl] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrLoading, setQrLoading] = useState<boolean>(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const generateQrSession = useCallback(async () => {
    setQrLoading(true);
    setQrError(null);
    try {
      const {code, link} = await createStremioQrLink();
      const dataUrl = await QRCode.toDataURL(link, {
        width: 240,
        margin: 2,
        color: {
          dark: '#0B0C10',
          light: '#FFFFFF',
        },
      });
      setQrCodeValue(code);
      setQrLinkUrl(link);
      setQrDataUrl(dataUrl);
    } catch (err) {
      setQrError(
        err instanceof Error ? err.message : 'Unable to start Fire TV QR linking.'
      );
      setQrCodeValue('');
      setQrDataUrl('');
    } finally {
      setQrLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      void generateQrSession();
    }
  }, [user, generateQrSession]);

  useEffect(() => {
    if (user || !qrCodeValue) return;

    const timer = window.setInterval(async () => {
      try {
        const res = await pollStremioQrLink(qrCodeValue);
        if (res.linked && res.user) {
          window.clearInterval(timer);
          onAuthenticated(res.user, res.authKey);
        }
      } catch {
        // Keep polling quietly while user scans on phone
      }
    }, 2500);

    return () => window.clearInterval(timer);
  }, [user, qrCodeValue, onAuthenticated]);

  async function handleCredentialLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError(null);
    if (!email.trim() || !password) {
      setLoginError('Enter both your Stremio email and password.');
      return;
    }

    setLoginLoading(true);
    try {
      const res = await loginWithStremioCredentials(email.trim(), password);
      if (res.authenticated && res.user) {
        setPassword('');
        onAuthenticated(res.user, res.authKey);
      } else {
        setLoginError('Stremio did not return an active session.');
      }
    } catch (err) {
      setLoginError(
        err instanceof Error ? err.message : 'Sign-in failed. Check your credentials.'
      );
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleCopyCode() {
    if (!qrCodeValue) return;
    try {
      await navigator.clipboard.writeText(qrCodeValue);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  async function handleDisconnectClick() {
    setDisconnecting(true);
    try {
      await onDisconnect();
    } finally {
      setDisconnecting(false);
    }
  }

  if (user) {
    return (
      <div className="space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-white/10">
          <div className="space-y-2">
            <p className="text-sm font-medium text-amber-400">
              Fire TV Stremio Account
            </p>
            <h1 className="font-display text-3xl lg:text-4xl font-bold text-slate-50 tracking-tight text-balance">
              {user.fullname || user.email || 'Connected Stremio Account'}
            </h1>
            <p className="text-sm text-slate-400">
              <span>{user.email || 'Linked via QR code'}</span>
              {user._id && (
                <>
                  <span className="mx-2" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-xs tabular-nums">
                    ID {user._id.slice(0, 10)}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onSyncAccountData}
              disabled={syncingData}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 text-sm font-medium inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-4 h-4 ${syncingData ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{syncingData ? 'Syncing...' : 'Sync Account & Plugins'}</span>
            </button>

            <button
              type="button"
              onClick={onContinueToPicker}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-semibold inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 whitespace-nowrap shrink-0"
            >
              <Film className="w-4 h-4" aria-hidden="true" />
              <span>Open Movie Picker</span>
            </button>

            <button
              type="button"
              onClick={handleDisconnectClick}
              disabled={disconnecting}
              className="min-h-[48px] px-5 py-2.5 rounded-xl border border-rose-400/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 text-sm font-medium inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>{disconnecting ? 'Disconnecting...' : 'Disconnect Session'}</span>
            </button>
          </div>
        </div>

        {syncError && (
          <div
            role="alert"
            className="p-4 rounded-xl border border-amber-400/30 bg-amber-500/10 text-sm text-amber-200"
          >
            {syncError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-[#14161D] border border-white/10">
            <p className="text-xs text-slate-400">Session State</p>
            <p className="mt-2 text-lg font-semibold text-emerald-300 inline-flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              <span>Linked to Stremio</span>
            </p>
          </div>
          <div className="p-5 rounded-2xl bg-[#14161D] border border-white/10">
            <p className="text-xs text-slate-400">Stremio Library Movies</p>
            <p className="mt-2 text-2xl font-display font-bold text-slate-50 tabular-nums">
              {libraryCount}
            </p>
          </div>
          <div className="p-5 rounded-2xl bg-[#14161D] border border-white/10">
            <p className="text-xs text-slate-400">Addon Catalog Picks</p>
            <p className="mt-2 text-2xl font-display font-bold text-slate-50 tabular-nums">
              {addonMoviesCount}
            </p>
          </div>
        </div>

        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-100">
                Plugins Added to Your Stremio Account ({addons.length})
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Stream servers and movie catalogs from these account plugins are automatically pulled into the in-app player and home screen.
              </p>
            </div>
          </div>

          {addons.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[#14161D] border border-white/10 text-sm text-slate-400">
              No plugins returned from this Stremio account yet. Click Sync Account & Plugins to retry.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {addons.map((addon) => {
                const roleLabel =
                  [
                    addon.hasStreams ? 'Stream Server Active' : null,
                    addon.hasMovieCatalog ? 'Movie Catalog' : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Metadata Plugin';

                return (
                  <div
                    key={addon.id}
                    className="p-4 rounded-2xl bg-[#14161D] border border-white/10 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <h3 className="font-medium text-slate-100 truncate">
                        {addon.name}
                      </h3>
                      <p className="mt-1 text-xs text-slate-400">
                        <span
                          className={
                            addon.hasStreams ? 'text-emerald-300 font-medium' : ''
                          }
                        >
                          {roleLabel}
                        </span>
                        {addon.version && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono tabular-nums">
                              {addon.version}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <PluginsManagerSection
          customServers={customServers}
          onAddCustomServer={onAddCustomServer}
          onRemoveCustomServer={onRemoveCustomServer}
        />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-sm font-medium text-amber-400">
            <Tv className="w-4 h-4" aria-hidden="true" />
            <span>Fire TV Edition</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-slate-50 tracking-tight text-balance">
            Link your Stremio account to start picking
          </h1>
          <p className="text-base text-slate-400 leading-relaxed">
            Scan the QR code from your phone for fast TV pairing, or sign in directly with your Stremio email and password.
          </p>
        </div>

        <button
          type="button"
          onClick={onContinueToPicker}
          className="min-h-[48px] px-5 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 self-start lg:self-auto whitespace-nowrap shrink-0"
        >
          Browse Picker Without Linking
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Primary Fire TV Flow: QR Code Pairing */}
        <section
          aria-labelledby="qr-link-heading"
          className="lg:col-span-7 p-6 sm:p-8 rounded-3xl bg-[#14161D] border border-white/10 flex flex-col justify-between gap-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <h2
                id="qr-link-heading"
                className="font-display text-2xl font-semibold text-slate-50 flex items-center gap-2.5"
              >
                <QrCode className="w-6 h-6 text-amber-400" aria-hidden="true" />
                <span>Pair Fire TV via QR Code</span>
              </h2>
              <p className="text-sm text-slate-400">
                Scan with your phone camera or open link.stremio.com while signed into Stremio.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void generateQrSession()}
              disabled={qrLoading}
              aria-label="Generate new QR code"
              className="min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 shrink-0"
            >
              <RefreshCw
                className={`w-4 h-4 ${qrLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>New Code</span>
            </button>
          </div>

          {qrError ? (
            <div
              role="alert"
              className="p-5 rounded-2xl border border-rose-400/30 bg-rose-500/10 text-sm text-rose-200 space-y-3"
            >
              <p>{qrError}</p>
              <button
                type="button"
                onClick={() => void generateQrSession()}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                Try Again
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-6 sm:gap-8 py-2">
              <div className="w-52 h-52 rounded-2xl bg-white p-3 flex items-center justify-center shrink-0 shadow-lg shadow-black/30">
                {qrLoading || !qrDataUrl ? (
                  <div className="flex flex-col items-center gap-2 text-slate-700">
                    <Loader2 className="w-8 h-8 animate-spin" aria-hidden="true" />
                    <span className="text-xs font-medium">Creating QR...</span>
                  </div>
                ) : (
                  <img
                    src={qrDataUrl}
                    alt={`Stremio TV link QR code for ${qrCodeValue}`}
                    className="w-full h-full object-contain"
                  />
                )}
              </div>

              <div className="flex-1 w-full space-y-4 text-center sm:text-left">
                <div>
                  <p className="text-xs text-slate-400">Pairing Code</p>
                  <div className="mt-1.5 flex items-center justify-center sm:justify-start gap-3">
                    <span className="font-mono text-4xl font-semibold tracking-[0.22em] text-amber-400 tabular-nums">
                      {qrCodeValue || '----'}
                    </span>
                    {qrCodeValue && (
                      <button
                        type="button"
                        onClick={() => void handleCopyCode()}
                        aria-label="Copy pairing code"
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                      >
                        {copiedCode ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-400" aria-hidden="true" />
                        ) : (
                          <Copy className="w-5 h-5" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                <ol className="space-y-1.5 text-sm text-slate-300">
                  <li>1. Open camera on your phone and scan the QR code.</li>
                  <li>2. Approve the link on Stremio in your phone browser.</li>
                  <li>3. This Fire TV screen signs in automatically.</li>
                </ol>

                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 pt-1">
                  {qrLinkUrl && (
                    <a
                      href={qrLinkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-medium inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    >
                      <span>Open link.stremio.com</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                  <span className="text-xs text-slate-400 inline-flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" aria-hidden="true" />
                    <span>Waiting for confirmation</span>
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Secondary Flow: Direct Stremio Email & Password */}
        <section
          aria-labelledby="password-login-heading"
          className="lg:col-span-5 p-6 sm:p-8 rounded-3xl bg-[#14161D] border border-white/10 flex flex-col justify-between"
        >
          <div className="space-y-1.5">
            <h2
              id="password-login-heading"
              className="font-display text-2xl font-semibold text-slate-50 flex items-center gap-2.5"
            >
              <KeyRound className="w-5 h-5 text-amber-400" aria-hidden="true" />
              <span>Email Sign In</span>
            </h2>
            <p className="text-sm text-slate-400">
              Sign in directly using your Stremio account email and password.
            </p>
          </div>

          <form onSubmit={handleCredentialLogin} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="stremio-email"
                className="block text-sm font-medium text-slate-200"
              >
                Stremio Email
              </label>
              <input
                id="stremio-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#0B0C10] border border-white/15 text-slate-100 placeholder:text-slate-500 text-base focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-amber-400"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="stremio-password"
                className="block text-sm font-medium text-slate-200"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="stremio-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter Stremio password"
                  className="w-full min-h-[48px] pl-4 pr-12 rounded-xl bg-[#0B0C10] border border-white/15 text-slate-100 placeholder:text-slate-500 text-base focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {loginError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl border border-rose-400/30 bg-rose-500/10 text-sm text-rose-200"
              >
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-base inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:opacity-60"
            >
              {loginLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  <span>Connecting...</span>
                </>
              ) : (
                <span>Sign In to Stremio</span>
              )}
            </button>
          </form>

          <p className="mt-5 text-xs text-slate-500 leading-relaxed">
            Credentials are sent securely over HTTPS to Stremio’s authentication service and never stored in browser storage.
          </p>
        </section>
      </div>

      <PluginsManagerSection
        customServers={customServers}
        onAddCustomServer={onAddCustomServer}
        onRemoveCustomServer={onRemoveCustomServer}
      />
    </div>
  );
}
