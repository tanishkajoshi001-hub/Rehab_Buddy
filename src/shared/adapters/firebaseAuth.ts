import type { AuthRole, AuthSession } from '../contracts';
import { backendClient, setStoredAccessToken } from './backendClient';
import {
  clearStoredAuthSession,
  loginLocalUser,
  registerLocalUser,
  setDemoAuthSession,
  setStoredAuthSession,
} from './localOfflineStore';

const AUTH_SESSION_STORAGE_KEY = 'rehabbuddy_auth_session_v1';

function readViteEnv(key: string): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return env?.[key]?.trim() ?? '';
}

export function isFirebaseClientConfigured(): boolean {
  return readViteEnv('VITE_FIREBASE_API_KEY').length > 0;
}

function persistAuthSession(session: AuthSession): void {
  setStoredAuthSession(session);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

async function firebaseEmailAuth(
  mode: 'signin' | 'signup',
  email: string,
  password: string
): Promise<{ idToken: string }> {
  const apiKey = readViteEnv('VITE_FIREBASE_API_KEY');
  const endpoint =
    mode === 'signup'
      ? `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(apiKey)}`
      : `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      returnSecureToken: true,
    }),
  });

  const data = (await res.json()) as { idToken?: string; error?: { message?: string } };
  if (!res.ok || !data.idToken) {
    throw new Error(data.error?.message || 'Firebase authentication failed.');
  }
  return { idToken: data.idToken };
}

export async function signUpWithBackend(input: {
  displayName: string;
  email: string;
  password: string;
  role: AuthRole;
}): Promise<AuthSession> {
  if (isFirebaseClientConfigured()) {
    const { idToken } = await firebaseEmailAuth('signup', input.email, input.password);
    const verified = await backendClient.verifyFirebaseToken(
      idToken,
      input.role,
      input.displayName
    );
    persistAuthSession(verified.session);
    return verified.session;
  }

  try {
    const demo = await backendClient.demoLogin(input.role, input.displayName, input.email);
    persistAuthSession(demo.session);
    return demo.session;
  } catch {
    // Fallback to local offline store when backend is not running
    return registerLocalUser(input);
  }
}

export async function signInWithBackend(input: {
  email: string;
  password: string;
  role: AuthRole;
}): Promise<AuthSession> {
  if (isFirebaseClientConfigured()) {
    const { idToken } = await firebaseEmailAuth('signin', input.email, input.password);
    const verified = await backendClient.verifyFirebaseToken(idToken, input.role);
    persistAuthSession(verified.session);
    return verified.session;
  }

  try {
    const demo = await backendClient.demoLogin(input.role, undefined, input.email);
    persistAuthSession(demo.session);
    return demo.session;
  } catch {
    return loginLocalUser(input);
  }
}

function shouldSkipUnconfiguredBackendInTests(): boolean {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const hasExplicitUrl = Boolean(env?.VITE_API_BASE_URL?.trim());
  const isTestMode = env?.MODE === 'test' || Boolean((globalThis as { vi?: unknown }).vi);
  return !hasExplicitUrl && isTestMode;
}

export async function signInDemoWithBackend(role: AuthRole): Promise<AuthSession> {
  if (shouldSkipUnconfiguredBackendInTests()) {
    return setDemoAuthSession(role);
  }
  try {
    const demo = await backendClient.demoLogin(role);
    persistAuthSession(demo.session);
    return demo.session;
  } catch {
    return setDemoAuthSession(role);
  }
}

export async function signInPatientWithCode(accessCode: string): Promise<AuthSession> {
  const res = await backendClient.loginWithPatientCode(accessCode);
  persistAuthSession(res.session);
  return res.session;
}

export function signOutBackend(): void {
  setStoredAccessToken(null);
  clearStoredAuthSession();
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}
