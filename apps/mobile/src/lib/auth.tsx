import { GoogleSignin, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as SecureStore from 'expo-secure-store';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { api, setAuthToken, setOnUnauthorized } from '@/lib/api';
import { unregisterPush } from '@/lib/push';
import { clearApiCache, invalidate } from '@/hooks/use-api';
import type { User } from '@/lib/types';

const TOKEN_KEY = 'envly.token';
const USER_KEY = 'envly.user';
// Native Google sign-in: the app asks Google for an ID token for the web client, which the server verifies.
// The Android client is matched by Google from the package name + signing certificate (no id needed here).
GoogleSignin.configure({
  webClientId: '223612098881-n0mlitl1o6rshsvo7ukqaa9hiiajle3k.apps.googleusercontent.com',
  iosClientId: '223612098881-2k5jtq00dsdfdv0t4s2m5hi19r3fm6rs.apps.googleusercontent.com',
});

type SessionResponse = { token: string; user: User; isNew?: boolean };

type AuthState = { loading: boolean; token: string | null; user: User | null };

type AuthContextValue = AuthState & {
  /** Email + password sign-in, in the app's own form. */
  signInWithEmail: (email: string, password: string) => Promise<void>;
  /** Account creation in the app's own form; signs in right away. */
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  /** Native Google account picker. Resolves false if the user cancelled. */
  signInWithGoogle: () => Promise<boolean>;
  /** Native Sign in with Apple (iOS). Resolves false if the user cancelled the Apple sheet. */
  signInWithApple: () => Promise<boolean>;
  signOut: () => Promise<void>;
  /** True right after creating an account (email, or first Google / Apple sign-in): show the welcome tour once. */
  welcomePending: boolean;
  /** Leave the welcome tour; it never comes back. */
  finishWelcome: () => void;
  /** Profile edited in the app (photo…): keep the cached user in step. */
  updateUser: (patch: Partial<User>) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ loading: true, token: null, user: null });
  const [welcomePending, setWelcomePending] = useState(false);

  function finishWelcome() {
    setWelcomePending(false);
    // Also tell the server (the website's tour, and the birthday question that follows the tour).
    void api('/api/profile', { method: 'PATCH', body: { onboarded: true } })
      .then(() => invalidate('/api/profile'))
      .catch(() => {});
  }

  async function signOut() {
    await unregisterPush(); // while still authenticated
    await Promise.all([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(USER_KEY)]);
    // Next Google sign-in shows the account picker again instead of reusing the last account.
    void GoogleSignin.signOut().catch(() => {});
    setAuthToken(null);
    clearApiCache();
    setState({ loading: false, token: null, user: null });
  }

  async function storeSession(token: string, user: User, isNew = false) {
    if (isNew) setWelcomePending(true);
    await SecureStore.setItemAsync(TOKEN_KEY, token);
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
    setAuthToken(token);
    setState({ loading: false, token, user });
  }

  function updateUser(patch: Partial<User>) {
    setState((s) => {
      if (!s.user) return s;
      const user = { ...s.user, ...patch };
      void SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
      return { ...s, user };
    });
  }

  async function signInWithEmail(email: string, password: string) {
    const res = await api<SessionResponse>('/api/auth/mobile', { method: 'POST', body: { email: email.trim(), password } });
    await storeSession(res.token, res.user);
  }

  async function signUpWithEmail(name: string, email: string, password: string) {
    const res = await api<SessionResponse>('/api/auth/mobile/register', {
      method: 'POST',
      body: { name: name.trim(), email: email.trim(), password },
    });
    await storeSession(res.token, res.user, true);
  }

  async function signInWithGoogle() {
    try {
      if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const res = await GoogleSignin.signIn();
      if (res.type !== 'success') return false;
      if (!res.data.idToken) throw new Error('Connexion Google interrompue, réessaie.');
      const session = await api<SessionResponse>('/api/auth/mobile/google', { method: 'POST', body: { idToken: res.data.idToken } });
      await storeSession(session.token, session.user, !!session.isNew);
      return true;
    } catch (e) {
      if (isErrorWithCode(e) && (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS)) return false;
      if (isErrorWithCode(e) && e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error('Les services Google Play ne sont pas disponibles sur cet appareil.');
      }
      throw e;
    }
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
    const { token, user, isNew } = await api<SessionResponse>('/api/auth/mobile/apple', {
      method: 'POST',
      body: { identityToken: credential.identityToken, fullName: credential.fullName },
    });
    await storeSession(token, user, !!isNew);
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

  return <AuthContext value={{ ...state, signInWithEmail, signUpWithEmail, signInWithGoogle, signInWithApple, signOut, welcomePending, finishWelcome, updateUser }}>{children}</AuthContext>;
}

export function useAuth() {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
