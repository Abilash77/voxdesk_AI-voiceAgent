import React, { useState } from 'react';
import { AudioLines, Loader2, Lock, Mic, ShieldCheck } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { HERO_VISUAL } from '../data/seedData';

export const SignInView: React.FC = () => {
  const { signIn } = useWorkspace();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      await signIn();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google sign-in was cancelled or blocked. Please try again.'
      );
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-[#0B0F19]">
      {/* Left: Brand Visual */}
      <div className="hidden lg:flex lg:col-span-7 relative overflow-hidden bg-slate-950 items-end p-12">
        <img
          src={HERO_VISUAL}
          alt="Abstract acoustic waveform sculpture"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/55 to-slate-950/20" />
        <div className="relative z-10 max-w-xl">
          <div className="flex items-center gap-2.5 text-white mb-6">
            <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center">
              <AudioLines className="w-5 h-5" />
            </div>
            <span className="text-xl font-semibold tracking-tight">VoxDesk</span>
          </div>
          <h1 className="text-4xl font-semibold text-white leading-tight tracking-tight mb-4">
            Human-grade AI voice agents for e-commerce and healthcare support.
          </h1>
          <p className="text-slate-300 text-base leading-relaxed">
            Real-time bidirectional voice streaming in English, Hindi, and Telugu with live function calling, confirmation gates, duplicate-booking protection, and knowledge base grounding.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-6 pt-8 border-t border-white/15">
            <div>
              <div className="text-2xl font-semibold font-mono tabular text-white">50+</div>
              <div className="text-xs text-slate-400 mt-1">Products & 100 Orders</div>
            </div>
            <div>
              <div className="text-2xl font-semibold font-mono tabular text-white">20</div>
              <div className="text-xs text-slate-400 mt-1">Doctors · 10 Depts</div>
            </div>
            <div>
              <div className="text-2xl font-semibold font-mono tabular text-white">3 Lang</div>
              <div className="text-xs text-slate-400 mt-1">EN · HI · TE Auto</div>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Sign-In Form */}
      <div className="lg:col-span-5 flex items-center justify-center p-8 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-2.5 mb-8">
            <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center">
              <AudioLines className="w-5 h-5" />
            </div>
            <span className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
              VoxDesk
            </span>
          </div>

          <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
            Sign in to your workspace
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
            Your voice agents, call transcripts, orders, appointments, and knowledge base are tenant-isolated in Firebase Firestore.
          </p>

          {error && (
            <div className="mt-5 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            onClick={() => void handleLogin()}
            disabled={loading}
            className="mt-7 w-full h-11 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-medium text-sm flex items-center justify-center gap-2.5 transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Signing in…
              </>
            ) : (
              <>
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="currentColor"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                Continue with Google
              </>
            )}
          </button>

          <div className="mt-8 space-y-3 pt-6 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-2.5">
              <Mic className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Free-tier browser voice calls powered by Gemini Live API</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Server-side API credentials with zero browser key exposure</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Synthetic demo data only · No card, PIN, or OTP collection</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
