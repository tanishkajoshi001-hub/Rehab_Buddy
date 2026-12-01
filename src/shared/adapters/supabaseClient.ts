/**
 * @fileoverview Safe Supabase Client Factory for RehabBuddy.
 *
 * - Reads public configuration (`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`)
 *   without throwing when credentials are omitted during offline/demo runs.
 * - Uses only public/publishable credentials; NEVER includes service_role secrets.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { publicAppConfig } from '../../app/config/env';

let cachedClient: SupabaseClient | null = null;

function readPublicAnonKey(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return env?.VITE_SUPABASE_ANON_KEY?.trim() ?? '';
}

export function isSupabaseConfigured(): boolean {
  return Boolean(publicAppConfig.supabaseUrl && publicAppConfig.supabaseAnonKeyConfigured);
}

/**
 * Returns a singleton browser SupabaseClient when public env vars are configured,
 * or null in offline-first / demo mode.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (!cachedClient) {
    const anonKey = readPublicAnonKey();
    if (!publicAppConfig.supabaseUrl || !anonKey) {
      return null;
    }
    cachedClient = createClient(publicAppConfig.supabaseUrl, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }
  return cachedClient;
}

/** Resets cached client (test utility only). */
export function resetSupabaseClientForTests(): void {
  cachedClient = null;
}
