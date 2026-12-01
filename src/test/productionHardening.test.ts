import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { loadPublicAppConfig } from '../app/config/env';

function makeUnsignedJwt(role: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ role, iss: 'supabase' })).toString('base64url');
  return `${header}.${payload}.signature`;
}

describe('Mission 12 Production Configuration & Deployment Hardening', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('defaults cleanly to demo_offline when Supabase env vars are omitted', () => {
    const cfg = loadPublicAppConfig({});
    expect(cfg.configurationStatus).toBe('demo_offline');
    expect(cfg.supabaseUrl).toBeNull();
    expect(cfg.supabaseAnonKeyConfigured).toBe(false);
    expect(cfg.configWarning).toBeNull();
  });

  it('accepts valid HTTPS Supabase URL + public anon key', () => {
    const anonJwt = makeUnsignedJwt('anon');
    const cfg = loadPublicAppConfig({
      VITE_APP_ENV: 'production',
      VITE_DEFAULT_LANGUAGE: 'hi',
      VITE_SUPABASE_URL: 'https://demo-proj.supabase.co',
      VITE_SUPABASE_ANON_KEY: anonJwt,
    });
    expect(cfg.configurationStatus).toBe('cloud_ready');
    expect(cfg.appEnv).toBe('production');
    expect(cfg.defaultLanguage).toBe('hi');
    expect(cfg.supabaseUrl).toBe('https://demo-proj.supabase.co');
    expect(cfg.supabaseAnonKeyConfigured).toBe(true);
    expect(cfg.configWarning).toBeNull();
  });

  it('rejects non-HTTPS remote Supabase URLs while permitting localhost HTTP', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const insecureRemote = loadPublicAppConfig({
      VITE_SUPABASE_URL: 'http://remote-clinic.example.com',
      VITE_SUPABASE_ANON_KEY: makeUnsignedJwt('anon'),
    });
    expect(insecureRemote.supabaseUrl).toBeNull();
    expect(insecureRemote.configurationStatus).toBe('misconfigured');

    const localHttp = loadPublicAppConfig({
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_ANON_KEY: makeUnsignedJwt('anon'),
    });
    expect(localHttp.supabaseUrl).toBe('http://127.0.0.1:54321');
    expect(localHttp.configurationStatus).toBe('cloud_ready');
  });

  it('blocks accidental service_role JWTs from initializing in browser without logging the secret', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fakeServiceRole = makeUnsignedJwt('service_role');

    const cfg = loadPublicAppConfig({
      VITE_SUPABASE_URL: 'https://demo-proj.supabase.co',
      VITE_SUPABASE_ANON_KEY: fakeServiceRole,
    });

    expect(cfg.supabaseAnonKeyConfigured).toBe(false);
    expect(cfg.configurationStatus).toBe('misconfigured');
    expect(cfg.configWarning).toMatch(/service_role/i);
    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(errSpy.mock.calls)).not.toContain(fakeServiceRole);
  });

  it('enforces SPA rewrites, SW no-cache, WASM MIME, and camera Permissions-Policy in vercel.json', () => {
    const vercelPath = path.resolve(process.cwd(), 'vercel.json');
    const raw = fs.readFileSync(vercelPath, 'utf8');
    const parsed = JSON.parse(raw) as {
      buildCommand: string;
      outputDirectory: string;
      rewrites: Array<{ source: string; destination: string }>;
      headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };

    expect(parsed.buildCommand).toBe('npm run build');
    expect(parsed.outputDirectory).toBe('dist');
    expect(parsed.rewrites.some((r) => r.destination === '/index.html')).toBe(true);

    const swHeaders = parsed.headers.find((h) => h.source === '/sw.js');
    expect(swHeaders?.headers.some((h) => h.key === 'Cache-Control' && h.value.includes('no-cache'))).toBe(true);

    const wasmHeaders = parsed.headers.find((h) => h.source.includes('wasm'));
    expect(wasmHeaders?.headers.some((h) => h.key === 'Content-Type' && h.value === 'application/wasm')).toBe(true);

    const globalHeaders = parsed.headers.find((h) => h.source === '/(.*)');
    expect(globalHeaders?.headers.some((h) => h.key === 'Permissions-Policy' && h.value.includes('camera=(self)'))).toBe(true);
  });
});
