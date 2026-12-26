import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import supabase from '../lib/supabase';
import { signInWithGoogle } from '../lib/googleAuth';
import { useAuth } from '../contexts/AuthContext';

export default function Login() {
  const { user, loading } = useAuth();
  const [email, setEmail] = useState('demo@omnichat.app');
  const [password, setPassword] = useState('password123');
  const [isSignUp, setIsSignUp] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && user) return <Navigate to="/" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      if (isSignUp) {
        const { error: err } = await supabase.auth.signUp({ email, password });
        if (err) throw err;
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Auth failed');
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[var(--bg)]">
      <div className="relative hidden lg:block overflow-hidden">
        <img src="/images/hero-chat.jpg" alt="" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-tr from-[#075e54]/90 to-[#128c7e]/50" />
        <div className="relative z-10 h-full flex flex-col justify-end p-12 text-white">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur grid place-items-center font-black text-xl">O</div>
            <span className="text-2xl font-semibold tracking-tight">OmniChat</span>
          </div>
          <h1 className="text-4xl font-semibold leading-tight max-w-md">Groups, channels, and secret chats in one living room.</h1>
          <p className="mt-4 text-white/80 max-w-sm">Telegram-grade spaces with WhatsApp warmth. 200k groups, comment threads, stories, catalogs.</p>
        </div>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-2 mb-8">
            <div className="w-10 h-10 rounded-2xl bg-[var(--accent)] text-white grid place-items-center font-black">O</div>
            <span className="text-xl font-semibold">OmniChat</span>
          </div>
          <h2 className="text-2xl font-semibold">{isSignUp ? 'Create account' : 'Welcome back'}</h2>
          <p className="text-sm text-[var(--muted)] mt-1 mb-6">Demo: demo@omnichat.app / password123</p>
          <form onSubmit={submit} className="space-y-3">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="oc-input" />
            <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="oc-input" />
            {error && <p className="text-sm text-rose-400">{error}</p>}
            <button type="submit" disabled={busy} className="oc-btn w-full">{busy ? 'Please wait…' : isSignUp ? 'Sign up' : 'Sign in'}</button>
          </form>
          <div className="my-4 text-center text-xs text-[var(--muted)]">or</div>
          <button type="button" onClick={() => signInWithGoogle('OmniChat')} className="w-full h-11 rounded-xl border border-[var(--border)] bg-[var(--elev)] hover:bg-[var(--hover)] text-sm font-medium">
            Continue with Google
          </button>
          <button type="button" className="w-full mt-4 text-sm text-[var(--accent)]" onClick={() => setIsSignUp((v) => !v)}>
            {isSignUp ? 'Already have an account? Sign in' : 'Need an account? Sign up'}
          </button>
        </div>
      </div>
    </div>
  );
}
