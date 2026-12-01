import type { SupportedLanguage } from '../../shared/contracts';

export type AppEnvironment = 'development' | 'staging' | 'production';
export type SupabaseConfigStatus = 'demo_offline' | 'cloud_ready' | 'misconfigured';

export interface PublicAppConfig {
  appEnv: AppEnvironment;
  defaultLanguage: SupportedLanguage;
  supabaseUrl: string | null;
  supabaseAnonKeyConfigured: boolean;
  configurationStatus: SupabaseConfigStatus;
  configWarning: string | null;
}

function readEnvString(
  key: string,
  overrideEnv?: Record<string, string | undefined>
): string {
  const env =
    overrideEnv ??
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return env?.[key]?.trim() ?? '';
}

function isLocalhostHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized === '[::1]'
  );
}

function isServiceRoleJwt(rawKey: string): boolean {
  const segments = rawKey.split('.');
  if (segments.length !== 3) return false;
  try {
    const base64 = segments[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const decoded =
      typeof atob === 'function'
        ? atob(padded)
        : Buffer.from(padded, 'base64').toString('utf8');
    const payload = JSON.parse(decoded) as { role?: unknown };
    return payload.role === 'service_role';
  } catch {
    return false;
  }
}

/**
 * Validates and normalizes public client configuration at startup.
 * Never logs or exposes secret keys, and blocks privileged service_role JWTs from
 * ever initializing inside browser bundles.
 */
export function loadPublicAppConfig(
  overrideEnv?: Record<string, string | undefined>
): PublicAppConfig {
  const rawEnv = readEnvString('VITE_APP_ENV', overrideEnv);
  const appEnv: AppEnvironment =
    rawEnv === 'staging' || rawEnv === 'production' ? rawEnv : 'development';

  const rawLang = readEnvString('VITE_DEFAULT_LANGUAGE', overrideEnv);
  const defaultLanguage: SupportedLanguage = rawLang === 'hi' ? 'hi' : 'en';

  const warnings: string[] = [];

  const rawSupabaseUrl = readEnvString('VITE_SUPABASE_URL', overrideEnv);
  let supabaseUrl: string | null = null;
  if (rawSupabaseUrl) {
    try {
      const parsed = new URL(rawSupabaseUrl);
      if (parsed.protocol === 'https:') {
        supabaseUrl = rawSupabaseUrl;
      } else if (parsed.protocol === 'http:' && isLocalhostHostname(parsed.hostname)) {
        supabaseUrl = rawSupabaseUrl;
      } else {
        const msg =
          'VITE_SUPABASE_URL must use HTTPS for non-local hosts; ignoring insecure/invalid value.';
        warnings.push(msg);
        console.warn(msg);
      }
    } catch {
      const msg = 'VITE_SUPABASE_URL is not a valid URL; ignoring invalid value.';
      warnings.push(msg);
      console.warn(msg);
    }
  }

  const rawAnonKey = readEnvString('VITE_SUPABASE_ANON_KEY', overrideEnv);
  let supabaseAnonKeyConfigured = rawAnonKey.length > 0;
  if (supabaseAnonKeyConfigured && isServiceRoleJwt(rawAnonKey)) {
    supabaseAnonKeyConfigured = false;
    const msg =
      'VITE_SUPABASE_ANON_KEY contains a service_role JWT; refusing to initialize privileged credentials in browser.';
    warnings.push(msg);
    console.error(msg);
  }

  if (Boolean(supabaseUrl) !== supabaseAnonKeyConfigured && warnings.length === 0) {
    const msg =
      'Incomplete Supabase configuration: both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are required for cloud mode; running in offline/demo fallback.';
    warnings.push(msg);
    console.warn(msg);
  }

  const configurationStatus: SupabaseConfigStatus =
    supabaseUrl && supabaseAnonKeyConfigured
      ? 'cloud_ready'
      : warnings.length > 0
        ? 'misconfigured'
        : 'demo_offline';

  return {
    appEnv,
    defaultLanguage,
    supabaseUrl,
    supabaseAnonKeyConfigured,
    configurationStatus,
    configWarning: warnings.length > 0 ? warnings.join(' ') : null,
  };
}

export const publicAppConfig = loadPublicAppConfig();
