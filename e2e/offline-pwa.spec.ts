import { test, expect } from '@playwright/test';

test.describe('Offline PWA Precaching, Lazy Chunks & Privacy Exclusion', () => {
  test('precaches Vite JS/CSS & lazy doctor chunks, loads /patient and /doctor offline, and excludes sensitive URLs', async ({
    page,
    context,
  }) => {
    await page.goto('/');

    // Wait for the built production Service Worker to install and activate cleanly
    const swInfo = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return null;
      const reg = await navigator.serviceWorker.ready;
      const keys = await caches.keys();
      const cachedUrls: string[] = [];
      for (const k of keys) {
        const c = await caches.open(k);
        const reqs = await c.keys();
        for (const r of reqs) {
          cachedUrls.push(new URL(r.url).pathname);
        }
      }
      return {
        hasActive: Boolean(reg.active),
        cacheNames: keys,
        cachedUrls,
      };
    });

    expect(swInfo).not.toBeNull();
    expect(swInfo?.hasActive).toBe(true);
    expect(swInfo?.cacheNames.length).toBeGreaterThan(0);

    // Must precache built Vite JS/CSS chunks AND lazy doctor chunk BEFORE user ever visits /doctor
    expect(swInfo?.cachedUrls.some((u) => /^\/assets\/index-.*\.js$/.test(u))).toBe(true);
    expect(swInfo?.cachedUrls.some((u) => /^\/assets\/doctor-.*\.js$/.test(u))).toBe(true);
    expect(swInfo?.cachedUrls.some((u) => /^\/assets\/index-.*\.css$/.test(u))).toBe(true);
    expect(swInfo?.cachedUrls).toContain('/models/pose_landmarker_lite.task');
    expect(swInfo?.cachedUrls).toContain('/wasm/vision_wasm_internal.wasm');

    // Privacy check: mock ALL sensitive API prefixes & token-bearing requests -> MUST NOT be cached
    const sensitiveRoutes = [
      '/rest/v1/session_records',
      '/auth/v1/user',
      '/storage/v1/object/avatars/1',
      '/api/private-patient?token=secret123',
      '/functions/v1/assign-plan',
      '/realtime/v1/websocket',
    ];

    for (const pathPattern of ['/rest/**', '/auth/**', '/storage/**', '/api/**', '/functions/**', '/realtime/**']) {
      await page.route(`**${pathPattern}`, async (route) => {
        await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
      });
    }

    await page.evaluate(async (urls) => {
      for (const u of urls) {
        await fetch(u, { headers: { Authorization: 'Bearer test-token' } }).catch(() => undefined);
      }
    }, sensitiveRoutes);

    const cachedAfterApiCalls = await page.evaluate(async () => {
      const keys = await caches.keys();
      const urls: string[] = [];
      for (const k of keys) {
        const c = await caches.open(k);
        const reqs = await c.keys();
        for (const r of reqs) urls.push(r.url);
      }
      return urls;
    });

    for (const prefix of ['/rest/', '/auth/', '/storage/', '/api/', '/functions/', '/realtime/']) {
      expect(cachedAfterApiCalls.some((u) => u.includes(prefix))).toBe(false);
    }

    // Disconnect network completely -> verify cold reload on /patient AND never-visited lazy /doctor
    await context.setOffline(true);

    await page.goto('/patient');
    await expect(page.getByTestId('screen-p01-language')).toBeVisible();

    await page.goto('/doctor');
    await expect(page.getByTestId('doctor-workspace')).toBeVisible();
    await expect(page.getByTestId('doctor-patient-demo-patient-001')).toBeVisible();

    await context.setOffline(false);
  });
});
