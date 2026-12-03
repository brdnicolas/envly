import * as AppleAuthentication from 'expo-apple-authentication';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { api, API_URL, setAuthToken, setOnUnauthorized } from '@/lib/api';
import { unregisterPush } from '@/lib/push';
import { clearApiCache } from '@/hooks/use-api';
import type { User } from '@/lib/types';

const TOKEN_KEY = 'envly.token';
const USER_KEY = 'envly.user';
/** Anti-forgery value of the browser sign-in in progress (kept on disk: Android may relaunch the app). */
const PENDING_STATE_KEY = 'envly.authState';

/** One completion at a time: on Android both the auth session and the envly://auth route may deliver the token. */
let completing: Promise<boolean> | null = null;

type AuthState = { loading: boolean; token: string | null; user: User | null };

type AuthContextValue = AuthState & {
  /** Sign in (or up) on envly.fr — Google or email — and come back with a token. Resolves false if cancelled. */
  signInWithBrowser: (mode?: 'signin' | 'signup') => Promise<boolean>;
  /**
   * Finish a browser sign-in from the envly://auth redirect (Android can deliver it as a deep link
   * instead of to the auth session). Only accepts the state of a sign-in started on this device.
   */
  completeBrowserSignIn: (token: string | undefined, state: string | undefined) => Promise<boolean>;
  /** Native Sign in with Apple (iOS). Resolves false if the user cancelled the Apple sheet. */
  signInWithApple: () => Promise<boolean>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ loading: true, token: null, user: null });

  async function signOut() {
    await unregisterPush(); // while still authenticated
    await Promise.all([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(USER_KEY)]);
    setAuthToken(null);
    clearApiCache();
    setState({ loading: false, token: null, user: null });
  }

  async function storeSession(token: string, user: User) {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
    setAuthToken(token);
    setState({ loading: false, token, user });
  }

  async function signInWithBrowser(mode: 'signin' | 'signup' = 'signin') {
    const state = randomState();
    await SecureStore.setItemAsync(PENDING_STATE_KEY, state);
    const result = await WebBrowser.openAuthSessionAsync(
      `${API_URL}/api/auth/mobile/authorize?state=${state}${mode === 'signup' ? '&mode=signup' : ''}`,
      'envly://auth'
    );
    if (result.type !== 'success') return false;
    const params = new URL(result.url).searchParams;
    const ok = await completeBrowserSignIn(params.get('token') ?? undefined, params.get('state') ?? undefined);
    if (!ok && !(await SecureStore.getItemAsync(TOKEN_KEY))) throw new Error('Connexion interrompue, réessaie.');
    return true;
  }

  function completeBrowserSignIn(token: string | undefined, state: string | undefined) {
    completing ??= (async () => {
      try {
        const pending = await SecureStore.getItemAsync(PENDING_STATE_KEY);
        if (!token || !state || !pending || state !== pending) return false;
        await SecureStore.deleteItemAsync(PENDING_STATE_KEY);
        setAuthToken(token);
        const user = await api<User>('/api/profile');
        await storeSession(token, user);
        return true;
      } finally {
        completing = null;
      }
    })();
    return completing;
  }

  async function signInWithApple() {
    let credential: AppleAuthentication.AppleAuthenticationCredential;
    try {
      credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return false;
      throw e;
    }
    if (!credential.identityToken) throw new Error('Connexion Apple interrompue, réessaie.');
    // Apple gives the name only the first time: the server keeps it.
    const { token, user } = await api<{ token: string; user: User }>('/api/auth/mobile/apple', {
      method: 'POST',
      body: { identityToken: credential.identityToken, fullName: credential.fullName },
    });
    await storeSession(token, user);
    return true;
  }

  useEffect(() => {
    (async () => {
      try {
        const [token, user] = await Promise.all([
          SecureStore.getItemAsync(TOKEN_KEY),
          SecureStore.getItemAsync(USER_KEY),
        ]);
        setAuthToken(token);
        setState({ loading: false, token, user: user ? (JSON.parse(user) as User) : null });
      } catch {
        setState({ loading: false, token: null, user: null });
      }
    })();
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => void signOut());
    return () => setOnUnauthorized(null);
  });

  return <AuthContext value={{ ...state, signInWithBrowser, completeBrowserSignIn, signInWithApple, signOut }}>{children}</AuthContext>;
}

export function useAuth() {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

function randomState() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < 32; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}
