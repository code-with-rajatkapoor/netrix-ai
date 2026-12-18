import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { GitBranch, Loader2, LogIn, UserPlus, AlertCircle } from 'lucide-react';
import { AUTH_TOKEN_KEY, authApi } from '../api/client';

interface LoginPageProps {
  onAuthenticated: (token: string) => void;
  initialMode?: 'login' | 'register';
}

function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const detail = (err.response?.data as { detail?: unknown } | undefined)?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0] as { msg?: string };
      if (first?.msg) return first.msg;
    }
    if (!err.response) return 'Cannot reach the API server.';
  }
  return 'Something went wrong. Please try again.';
}

export default function LoginPage({ onAuthenticated, initialMode = 'login' }: LoginPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDemoLoading, setIsDemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    document.documentElement.classList.toggle('dark', savedTheme !== 'light');
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      if (mode === 'register') {
        await authApi.register(email.trim(), password, fullName.trim());
      }
      const response = await authApi.login(email.trim(), password);
      const token = response.data.access_token;
      localStorage.setItem(AUTH_TOKEN_KEY, token);
      onAuthenticated(token);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemo = async () => {
    setError(null);
    setIsDemoLoading(true);
    try {
      const response = await authApi.demo();
      const token = response.data.access_token;
      localStorage.setItem(AUTH_TOKEN_KEY, token);
      onAuthenticated(token);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.18),_transparent_45%),radial-gradient(circle_at_bottom,_rgba(59,130,246,0.16),_transparent_40%)]" />
      <div className="w-full max-w-md relative z-10">
        <div className="flex items-center justify-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-primary flex items-center justify-center">
            <GitBranch className="w-6 h-6 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Netrix AI</h1>
            <p className="text-sm text-muted-foreground">Connecting Networks. Predicting Risks.</p>
          </div>
        </div>

        <div className="bg-slate-900/80 backdrop-blur border border-cyan-500/20 rounded-2xl p-6 shadow-2xl">
          <div className="grid grid-cols-2 gap-2 p-1 bg-muted rounded-lg mb-5">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(null); }}
              className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                mode === 'login' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(null); }}
              className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                mode === 'register' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Create Account
            </button>
          </div>

          <button
            type="button"
            onClick={handleDemo}
            disabled={isDemoLoading || isSubmitting}
            className="w-full mb-4 py-2.5 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-100 font-medium hover:bg-cyan-500/25 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isDemoLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Try Demo Network
          </button>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="full_name" className="block text-sm font-medium mb-1">Full Name</label>
                <input
                  id="full_name"
                  type="text"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  className="w-full px-4 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
                  placeholder="Jane Analyst"
                />
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-sm font-medium mb-1">Email</label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full px-4 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
                placeholder="you@example.com"
                autoComplete="email"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium mb-1">Password</label>
              <input
                id="password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full px-4 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
                placeholder="••••••••"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 text-red-500 text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {mode === 'register' && (
              <p className="text-xs text-muted-foreground">
                The first account becomes an administrator. Later accounts can analyse networks and configure AI settings.
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : mode === 'login' ? (
                <LogIn className="w-4 h-4" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              {mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
