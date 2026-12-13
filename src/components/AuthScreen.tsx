import { useEffect, useState, type FormEvent } from 'react';
import {
  Mail,
  Lock,
  User,
  AtSign,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Check,
  AlertCircle,
  Heart,
  MessageCircle,
  X,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { formatRelativeTime, isSafeMediaUrl } from '../lib/format';
import { Avatar } from './Avatar';
import { AnimatedModal } from './AnimatedModal';
import type { AuthUser } from '../types';

interface AuthScreenProps {
  onAuthenticated: (token: string, user: AuthUser) => void;
}

interface PreviewPost {
  id: string;
  content: string;
  imageUrl: string;
  createdAt: string;
  likesCount: number;
  commentsCount: number;
  author: {
    id: string;
    username: string;
    fullName: string;
    headline: string;
    avatarUrl: string;
  };
}

const USERNAME_RE = /^[a-zA-Z0-9_]{3,24}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REMEMBERED_ID_KEY = 'connecthub_remembered_identifier';

function ConnectHubLogo({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="36" height="36" rx="10" fill="#18181B" />
      <circle cx="13.5" cy="18" r="5" stroke="#FFFFFF" strokeWidth="2.1" />
      <circle cx="22.5" cy="18" r="5" stroke="#FFFFFF" strokeWidth="2.1" strokeOpacity="0.6" />
      <circle cx="18" cy="18" r="1.75" fill="#FFFFFF" />
    </svg>
  );
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'admin'>(() =>
    window.location.hash === '#admin' ? 'admin' : 'login'
  );
  const [panelVisible, setPanelVisible] = useState(true);

  const [adminStatus, setAdminStatus] = useState<{
    adminClaimed: boolean;
    envPasscodeConfigured: boolean;
  }>({ adminClaimed: false, envPasscodeConfigured: false });

  const [preview, setPreview] = useState<{
    stats: { members: number; posts: number };
    posts: PreviewPost[];
  }>({ stats: { members: 0, posts: 0 }, posts: [] });

  // Login form state
  const [identifier, setIdentifier] = useState(() => {
    try {
      return window.localStorage.getItem(REMEMBERED_ID_KEY) || '';
    } catch {
      return '';
    }
  });
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return Boolean(window.localStorage.getItem(REMEMBERED_ID_KEY));
    } catch {
      return false;
    }
  });
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);

  // Registration form state
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPw, setShowRegPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // Separate Admin Portal state
  const [adminName, setAdminName] = useState('Campus Administrator');
  const [adminUsername, setAdminUsername] = useState('admin');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPw, setShowAdminPw] = useState(false);

  // Forgot password modal state
  const [forgotOpen, setForgotOpen] = useState(false);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest<{ adminClaimed: boolean; envPasscodeConfigured: boolean }>('/api/auth/admin-status')
      .then(setAdminStatus)
      .catch(() => {});

    apiRequest<{ stats: { members: number; posts: number }; posts: PreviewPost[] }>(
      '/api/posts/public-preview'
    )
      .then(setPreview)
      .catch(() => {});
  }, []);

  function switchMode(nextMode: 'login' | 'register' | 'admin') {
    if (nextMode === mode) return;
    setError('');
    setPanelVisible(false);
    window.setTimeout(() => {
      setMode(nextMode);
      if (nextMode === 'admin') {
        window.history.replaceState(null, '', '#admin');
      } else if (window.location.hash === '#admin') {
        window.history.replaceState(null, '', window.location.pathname);
      }
      requestAnimationFrame(() => setPanelVisible(true));
    }, 140);
  }

  // Real-time registration validation helpers
  const trimmedName = fullName.trim();
  const normalizedUsername = username.trim().toLowerCase();
  const normalizedEmail = email.trim().toLowerCase();

  const nameValid = trimmedName.length >= 2 && trimmedName.length <= 80;
  const usernameValid = USERNAME_RE.test(normalizedUsername);
  const emailValid = EMAIL_RE.test(normalizedEmail);
  const passwordValid = regPassword.length >= 8;
  const passwordsMatch = confirmPassword.length > 0 && regPassword === confirmPassword;

  const passwordStrengthScore = (() => {
    let score = 0;
    if (regPassword.length >= 8) score += 1;
    if (/[A-Z]/.test(regPassword) && /[a-z]/.test(regPassword)) score += 1;
    if (/\d/.test(regPassword)) score += 1;
    if (/[^A-Za-z0-9]/.test(regPassword)) score += 1;
    return score;
  })();

  const passwordStrengthLabel =
    regPassword.length === 0
      ? ''
      : passwordStrengthScore <= 1
      ? 'Weak'
      : passwordStrengthScore === 2
      ? 'Fair'
      : passwordStrengthScore === 3
      ? 'Good'
      : 'Strong';

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      try {
        if (rememberMe && identifier.trim()) {
          window.localStorage.setItem(REMEMBERED_ID_KEY, identifier.trim());
        } else {
          window.localStorage.removeItem(REMEMBERED_ID_KEY);
        }
      } catch {
        // Ignore storage unavailability
      }

      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: { identifier: identifier.trim(), password: loginPassword },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setTouched({
      fullName: true,
      username: true,
      email: true,
      password: true,
      confirmPassword: true,
    });

    if (!nameValid || !usernameValid || !emailValid || !passwordValid || !passwordsMatch) {
      setError('Please resolve the highlighted fields before creating your account.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: {
          fullName: trimmedName,
          username: normalizedUsername,
          email: normalizedEmail,
          password: regPassword,
        },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAdminSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (!adminStatus.adminClaimed && !adminStatus.envPasscodeConfigured) {
        const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/admin/claim', {
          method: 'POST',
          body: {
            fullName: adminName,
            username: adminUsername,
            email: adminEmail,
            password: adminPassword,
          },
        });
        onAuthenticated(res.token, res.user);
      } else {
        const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/admin/login', {
          method: 'POST',
          body: { email: adminEmail, passcode: adminPassword },
        });
        onAuthenticated(res.token, res.user);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Administrator authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  const isFirstRunAdminSetup = !adminStatus.adminClaimed && !adminStatus.envPasscodeConfigured;

  // Separate dedicated Administrator Access Screen
  if (mode === 'admin') {
    return (
      <div className="min-h-screen bg-[#F7F7F8] flex flex-col justify-between">
        <header className="bg-white border-b border-neutral-200 px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className="flex items-center gap-2.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ConnectHubLogo size={30} />
            <span className="font-display font-bold text-lg tracking-tight text-neutral-900">
              ConnectHub
            </span>
          </button>

          <button
            type="button"
            onClick={() => switchMode('login')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-600 hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Member Sign In</span>
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center px-6 py-12">
          <div
            className={`w-full max-w-md bg-white border border-neutral-200 rounded-2xl p-7 sm:p-9 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
              panelVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
            }`}
          >
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-neutral-100 border border-neutral-200 flex items-center justify-center text-neutral-800 shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-xl font-bold text-neutral-900">
                  {isFirstRunAdminSetup ? 'First-Run Admin Setup' : 'Administrator Portal'}
                </h1>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Separate moderation and platform management access
                </p>
              </div>
            </div>

            {error ? (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            ) : null}

            <form onSubmit={handleAdminSubmit} className="space-y-4">
              {isFirstRunAdminSetup ? (
                <>
                  <p className="text-xs text-neutral-600 leading-relaxed bg-neutral-50 border border-neutral-200 rounded-xl p-3.5">
                    Create the initial platform administrator account. Once claimed, this setup form locks automatically.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label htmlFor="adm-name" className="block text-xs font-medium text-neutral-700">
                        Admin name
                      </label>
                      <input
                        id="adm-name"
                        type="text"
                        required
                        value={adminName}
                        onChange={(e) => setAdminName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-xl text-neutral-900 focus:outline-none focus:border-neutral-900 focus:ring-2 focus:ring-neutral-900/10 transition-all"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="adm-user" className="block text-xs font-medium text-neutral-700">
                        Username
                      </label>
                      <input
                        id="adm-user"
                        type="text"
                        required
                        value={adminUsername}
                        onChange={(e) => setAdminUsername(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-xl text-neutral-900 focus:outline-none focus:border-neutral-900 focus:ring-2 focus:ring-neutral-900/10 transition-all"
                      />
                    </div>
                  </div>
                </>
              ) : null}

              {(!adminStatus.envPasscodeConfigured || isFirstRunAdminSetup) && (
                <div className="space-y-1.5">
                  <label htmlFor="adm-email" className="block text-xs font-medium text-neutral-700">
                    Administrator email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="adm-email"
                      type="email"
                      required={isFirstRunAdminSetup}
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="admin@connecthub.edu"
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-xl text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900 focus:ring-2 focus:ring-neutral-900/10 transition-all"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="adm-pw" className="block text-xs font-medium text-neutral-700">
                  {isFirstRunAdminSetup ? 'Choose admin password' : 'Admin password or passcode'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="adm-pw"
                    type={showAdminPw ? 'text' : 'password'}
                    required
                    minLength={isFirstRunAdminSetup ? 8 : 1}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder={
                      isFirstRunAdminSetup ? 'Minimum 8 characters' : 'Enter administrator passcode'
                    }
                    className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-neutral-200 rounded-xl text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900 focus:ring-2 focus:ring-neutral-900/10 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPw((v) => !v)}
                    aria-label={showAdminPw ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer"
                  >
                    {showAdminPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-55 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer mt-2"
              >
                <span>
                  {submitting
                    ? 'Verifying...'
                    : isFirstRunAdminSetup
                    ? 'Claim Admin Account'
                    : 'Sign In to Admin Portal'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </main>

        <footer className="py-5 px-6 text-center text-xs text-neutral-400">
          ConnectHub Platform Administration
        </footer>
      </div>
    );
  }

  // Public Member Authentication Experience (Pure White & Charcoal Minimalist)
  return (
    <div className="min-h-screen bg-[#F7F7F8] text-neutral-900 flex flex-col">
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12">
        {/* Left Editorial Column: Subtle abstract connection motif + curated live community preview */}
        <section className="hidden lg:flex lg:col-span-6 xl:col-span-7 bg-white border-r border-neutral-200 relative overflow-hidden flex-col justify-between p-12 xl:p-16">
          {/* Subtle minimalist geometric connection network SVG */}
          <svg
            aria-hidden="true"
            viewBox="0 0 600 600"
            fill="none"
            className="pointer-events-none absolute -top-24 -right-24 w-[480px] h-[480px] text-neutral-200/75"
          >
            <circle cx="300" cy="300" r="220" stroke="currentColor" strokeWidth="1" />
            <circle cx="300" cy="300" r="145" stroke="currentColor" strokeWidth="1" strokeDasharray="4 6" />
            <line x1="140" y1="190" x2="365" y2="155" stroke="currentColor" strokeWidth="1" />
            <line x1="365" y1="155" x2="430" y2="345" stroke="currentColor" strokeWidth="1" />
            <line x1="140" y1="190" x2="235" y2="395" stroke="currentColor" strokeWidth="1" />
            <line x1="235" y1="395" x2="430" y2="345" stroke="currentColor" strokeWidth="1" />
            <circle cx="140" cy="190" r="5" fill="#D4D4D8" />
            <circle cx="365" cy="155" r="6" fill="#A1A1AA" />
            <circle cx="430" cy="345" r="5" fill="#D4D4D8" />
            <circle cx="235" cy="395" r="5" fill="#D4D4D8" />
          </svg>

          {/* Brand Header */}
          <div className="relative z-10 flex items-center gap-3">
            <ConnectHubLogo size={36} />
            <div>
              <span className="font-display font-bold text-xl tracking-tight text-neutral-900 block leading-none">
                ConnectHub
              </span>
              <span className="text-xs text-neutral-500 mt-1 block">
                Connect. Share. Discover.
              </span>
            </div>
          </div>

          {/* Center Editorial Showcase */}
          <div className="relative z-10 max-w-xl my-auto py-8 space-y-7">
            <div className="space-y-3">
              <h1 className="font-display text-4xl xl:text-[42px] font-bold tracking-tight text-neutral-900 leading-[1.12] text-balance">
                Meaningful conversations, shared in real time.
              </h1>
              <p className="text-[15px] text-neutral-600 leading-relaxed max-w-md">
                Publish moments, exchange ideas with your community, and message peers directly in a calm, distraction-free space.
              </p>
            </div>

            {/* Curated Live Community Preview Card */}
            {preview.posts[0] ? (
              <article className="bg-[#FAFAFA] border border-neutral-200 rounded-2xl overflow-hidden max-w-lg">
                <div className="p-5 space-y-3.5">
                  <div className="flex items-center gap-3">
                    <Avatar
                      src={preview.posts[0].author.avatarUrl}
                      name={preview.posts[0].author.fullName}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-neutral-900 truncate">
                        {preview.posts[0].author.fullName}
                      </p>
                      <p className="text-xs text-neutral-500 truncate">
                        @{preview.posts[0].author.username} ·{' '}
                        {formatRelativeTime(preview.posts[0].createdAt)}
                      </p>
                    </div>
                  </div>
                  <p className="text-sm text-neutral-700 leading-relaxed line-clamp-3">
                    {preview.posts[0].content}
                  </p>
                  {isSafeMediaUrl(preview.posts[0].imageUrl) ? (
                    <div className="rounded-xl overflow-hidden border border-neutral-200/80 bg-neutral-100">
                      <img
                        src={preview.posts[0].imageUrl}
                        alt={`Shared by ${preview.posts[0].author.fullName}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-48 object-cover"
                      />
                    </div>
                  ) : null}
                  <div className="flex items-center gap-5 text-xs text-neutral-500 tabular-nums pt-0.5">
                    <span className="inline-flex items-center gap-1.5">
                      <Heart className="w-3.5 h-3.5" />
                      {preview.posts[0].likesCount} likes
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MessageCircle className="w-3.5 h-3.5" />
                      {preview.posts[0].commentsCount} comments
                    </span>
                  </div>
                </div>
              </article>
            ) : null}
          </div>

          {/* Quiet Footer Metrics */}
          <div className="relative z-10 flex items-center gap-3 text-xs text-neutral-500 tabular-nums">
            <span>{preview.stats.members} members</span>
            <span aria-hidden="true">·</span>
            <span>{preview.stats.posts} public posts</span>
            <span aria-hidden="true">·</span>
            <span>Real-time messaging</span>
          </div>
        </section>

        {/* Right Column: Pure White Centered Auth Container */}
        <section className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between px-5 sm:px-8 py-8 sm:py-12">
          {/* Mobile Brand Header */}
          <div className="lg:hidden flex flex-col items-center text-center mb-6">
            <ConnectHubLogo size={40} />
            <h1 className="font-display text-2xl font-bold tracking-tight text-neutral-900 mt-3">
              ConnectHub
            </h1>
            <p className="text-xs text-neutral-500 mt-0.5">Connect. Share. Discover.</p>
          </div>

          <div className="my-auto w-full max-w-[420px] mx-auto">
            <div
              className={`bg-white border border-neutral-200 rounded-2xl p-6 sm:p-8 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                panelVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1.5'
              }`}
            >
              {/* Compact Identity Mark inside Card on Desktop */}
              <div className="hidden lg:flex items-center justify-between mb-6 pb-5 border-b border-neutral-100">
                <div className="flex items-center gap-2.5">
                  <ConnectHubLogo size={28} />
                  <span className="font-display font-bold text-base tracking-tight text-neutral-900">
                    ConnectHub
                  </span>
                </div>
                <span className="text-xs text-neutral-400">Connect. Share. Discover.</span>
              </div>

              {error ? (
                <div
                  role="alert"
                  className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              ) : null}

              {mode === 'login' ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-1 mb-5">
                    <h2 className="font-display text-2xl font-bold tracking-tight text-neutral-900">
                      Sign in
                    </h2>
                    <p className="text-sm text-neutral-500">
                      Welcome back. Enter your credentials to continue.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="login-email" className="block text-xs font-medium text-neutral-700">
                      Email or username
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-email"
                        type="text"
                        required
                        autoComplete="username"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="name@example.com or username"
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-neutral-200 rounded-xl text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900 focus:ring-2 focus:ring-neutral-900/10 transition-all"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="login-password" className="block text-xs font-medium text-neutral-700">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-password"
                        type={showLoginPw ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-neutral-200 rounded-xl text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900 focus:ring-2 focus:ring-neutral-900/10 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPw((v) => !v)}
                        aria-label={showLoginPw ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer"
                      >
                        {showLoginPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-0.5">
                    <label className="inline-flex items-center gap-2 text-xs text-neutral-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-neutral-300 accent-neutral-900"
                      />
                      <span>Remember me</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => setForgotOpen(true)}
                      className="text-xs font-medium text-neutral-600 hover:text-neutral-900 transition-colors cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-55 text-white text-sm font-semibold rounded-xl transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer mt-2"
                  >
                    <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <div className="pt-4 border-t border-neutral-100 text-center text-xs text-neutral-500">
                    New to ConnectHub?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="font-semibold text-neutral-900 hover:underline cursor-pointer"
                    >
                      Create an account
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleRegister} noValidate className="space-y-3.5">
                  <div className="space-y-1 mb-4">
                    <h2 className="font-display text-2xl font-bold tracking-tight text-neutral-900">
                      Create account
                    </h2>
                    <p className="text-sm text-neutral-500">
                      Join ConnectHub to share posts and connect with peers.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="reg-fullname" className="block text-xs font-medium text-neutral-700">
                      Full name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-fullname"
                        type="text"
                        required
                        autoComplete="name"
                        value={fullName}
                        onBlur={() => setTouched((t) => ({ ...t, fullName: true }))}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Aarav Mehta"
                        className={`w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border rounded-xl text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 transition-all ${
                          touched.fullName && !nameValid
                            ? 'border-red-400 focus:border-red-500 focus:ring-red-500/10'
                            : 'border-neutral-200 focus:border-neutral-900 focus:ring-neutral-900/10'
                        }`}
                      />
                    </div>
                    {touched.fullName && !nameValid ? (
                      <p className="text-[11px] text-red-600">Enter your full name (2–80 characters).</p>
                    ) : null}
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="reg-username" className="block text-xs font-medium text-neutral-700">
                      Username
                    </label>
                    <div className="relative">
                      <AtSign className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-username"
                        type="text"
                        required
                        autoComplete="username"
                        value={username}
                        onBlur={() => setTouched((t) => ({ ...t, username: true }))}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="aarav_m"
                        className={`w-full pl-10 pr-9 py-2.5 text-sm bg-white border rounded-xl text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 transition-all ${
                          touched.username && !usernameValid
                            ? 'border-red-400 focus:border-red-500 focus:ring-red-500/10'
                            : 'border-neutral-200 focus:border-neutral-900 focus:ring-neutral-900/10'
                        }`}
                      />
                      {username.length > 0 && usernameValid ? (
                        <Check className="w-4 h-4 text-emerald-600 absolute right-3 top-1/2 -translate-y-1/2" />
                      ) : null}
                    </div>
                    {touched.username && !usernameValid ? (
                      <p className="text-[11px] text-red-600">
                        Use 3–24 letters, numbers, or underscores.
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="reg-email" className="block text-xs font-medium text-neutral-700">
                      Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="aarav@college.edu"
                        className={`w-full pl-10 pr-9 py-2.5 text-sm bg-white border rounded-xl text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 transition-all ${
                          touched.email && !emailValid
                            ? 'border-red-400 focus:border-red-500 focus:ring-red-500/10'
                            : 'border-neutral-200 focus:border-neutral-900 focus:ring-neutral-900/10'
                        }`}
                      />
                      {email.length > 0 && emailValid ? (
                        <Check className="w-4 h-4 text-emerald-600 absolute right-3 top-1/2 -translate-y-1/2" />
                      ) : null}
                    </div>
                    {touched.email && !emailValid ? (
                      <p className="text-[11px] text-red-600">Enter a valid email address.</p>
                    ) : null}
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="reg-password" className="block text-xs font-medium text-neutral-700">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-password"
                        type={showRegPw ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={regPassword}
                        onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className={`w-full pl-10 pr-10 py-2.5 text-sm bg-white border rounded-xl text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 transition-all ${
                          touched.password && !passwordValid
                            ? 'border-red-400 focus:border-red-500 focus:ring-red-500/10'
                            : 'border-neutral-200 focus:border-neutral-900 focus:ring-neutral-900/10'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPw((v) => !v)}
                        aria-label={showRegPw ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer"
                      >
                        {showRegPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {regPassword.length > 0 ? (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex-1 grid grid-cols-4 gap-1">
                          {[1, 2, 3, 4].map((step) => (
                            <div
                              key={step}
                              className={`h-1 rounded-full transition-colors ${
                                passwordStrengthScore >= step
                                  ? passwordStrengthScore <= 1
                                    ? 'bg-red-500'
                                    : passwordStrengthScore === 2
                                    ? 'bg-amber-500'
                                    : 'bg-neutral-900'
                                  : 'bg-neutral-200'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[11px] text-neutral-500">{passwordStrengthLabel}</span>
                      </div>
                    ) : touched.password ? (
                      <p className="text-[11px] text-red-600">Password must be at least 8 characters.</p>
                    ) : null}
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="reg-confirm-password"
                      className="block text-xs font-medium text-neutral-700"
                    >
                      Confirm password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-confirm-password"
                        type={showConfirmPw ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        onBlur={() => setTouched((t) => ({ ...t, confirmPassword: true }))}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        className={`w-full pl-10 pr-10 py-2.5 text-sm bg-white border rounded-xl text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 transition-all ${
                          touched.confirmPassword && !passwordsMatch
                            ? 'border-red-400 focus:border-red-500 focus:ring-red-500/10'
                            : 'border-neutral-200 focus:border-neutral-900 focus:ring-neutral-900/10'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPw((v) => !v)}
                        aria-label={showConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer"
                      >
                        {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {touched.confirmPassword && !passwordsMatch ? (
                      <p className="text-[11px] text-red-600">Passwords do not match.</p>
                    ) : null}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-55 text-white text-sm font-semibold rounded-xl transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer mt-2"
                  >
                    <span>{submitting ? 'Creating account...' : 'Create Account'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <div className="pt-4 border-t border-neutral-100 text-center text-xs text-neutral-500">
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="font-semibold text-neutral-900 hover:underline cursor-pointer"
                    >
                      Sign in
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* Quiet Footer with Separate Administrator Portal Link */}
          <footer className="pt-6 text-center flex items-center justify-center gap-3 text-xs text-neutral-400">
            <span>ConnectHub</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => switchMode('admin')}
              className="hover:text-neutral-700 transition-colors cursor-pointer"
            >
              Administrator Portal
            </button>
          </footer>
        </section>
      </main>

      {/* Forgot Password Assistance Modal */}
      <AnimatedModal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        ariaLabel="Password recovery assistance"
        maxWidthClass="max-w-md"
      >
        <div className="bg-white border border-neutral-200 rounded-2xl p-6 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-neutral-900">
              Password Assistance
            </h3>
            <button
              type="button"
              onClick={() => setForgotOpen(false)}
              aria-label="Close modal"
              className="p-1.5 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-sm text-neutral-600 leading-relaxed">
            ConnectHub runs locally without an external email relay. If you are signed in on another session, you can change your password under <strong>Settings → Change Password</strong>. Otherwise, please ask your platform administrator for account assistance.
          </p>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100">
            <button
              type="button"
              onClick={() => setForgotOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-xl transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      </AnimatedModal>
    </div>
  );
}
