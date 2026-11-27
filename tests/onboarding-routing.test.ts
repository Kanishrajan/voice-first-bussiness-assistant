import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import apiApp from '../api/index.ts';

function compileVercelRewriteRegex(source: string): RegExp {
  return new RegExp(`^${source}$`);
}

describe('Vercel Onboarding Routing, Serverless API & Persistence Checks', () => {
  it('rewrites client routes including /onboarding to /index.html without breaking /api or static assets', () => {
    const vercelConfig = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8'),
    ) as { rewrites: Array<{ source: string; destination: string }> };

    const apiRule = vercelConfig.rewrites.find((r) => r.destination === '/api');
    const spaRule = vercelConfig.rewrites.find((r) => r.destination === '/index.html');

    expect(apiRule).toBeDefined();
    expect(spaRule).toBeDefined();

    const apiRegex = compileVercelRewriteRegex(apiRule!.source);
    const spaRegex = compileVercelRewriteRegex(spaRule!.source);

    // Client-side SPA routes must load /index.html
    for (const spaPath of [
      '/',
      '/onboarding',
      '/dashboard',
      '/assistant',
      '/auth/callback',
      '/reset-password',
      '/login',
      '/register',
      '/catalogue/share/madurai-handcraft-works',
    ]) {
      expect(apiRegex.test(spaPath), `${spaPath} must not match /api rule`).toBe(false);
      expect(spaRegex.test(spaPath), `${spaPath} must rewrite to /index.html`).toBe(true);
    }

    // API endpoints must route to /api serverless function and NOT /index.html
    for (const apiPath of ['/api/health', '/api/businesses', '/api/me', '/api/workspace']) {
      expect(apiRegex.test(apiPath), `${apiPath} must match /api rule`).toBe(true);
      expect(spaRegex.test(apiPath), `${apiPath} must not rewrite to /index.html`).toBe(false);
    }

    // Static assets & files with extensions must not be swallowed by SPA rewrite
    for (const assetPath of [
      '/assets/index-1234.js',
      '/src/assets/banner.png',
      '/favicon.ico',
      '/robots.txt',
    ]) {
      expect(spaRegex.test(assetPath), `${assetPath} must not rewrite to /index.html`).toBe(false);
    }
  });

  it('exports the Express API app from api/index.ts for Vercel serverless execution', () => {
    expect(typeof apiApp).toBe('function');
  });

  it('preserves /onboarding, /dashboard, /assistant, and explicit 404 NotFoundPage in App.tsx', () => {
    const appTsx = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    expect(appTsx).toContain('path="/onboarding"');
    expect(appTsx).toContain('path="/dashboard"');
    expect(appTsx).toContain('path="/assistant"');
    expect(appTsx).toContain('<Route path="*" element={<NotFoundPage />} />');
    expect(appTsx).not.toContain('<Route path="*" element={<Navigate to="/dashboard"');
  });

  it('persists onboarding business via POST /api/businesses before navigating for both Step 6 actions', () => {
    const onboardingSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/onboarding/OnboardingPage.tsx'),
      'utf8',
    );

    expect(onboardingSrc).toContain("apiFetch<{ business: BusinessProfile }>('/api/businesses'");
    expect(onboardingSrc).toContain("method: 'POST'");
    expect(onboardingSrc).toContain('await refreshWorkspace(result.business.id)');
    expect(onboardingSrc).toContain("navigate(goToAssistant ? '/assistant' : '/dashboard'");
    expect(onboardingSrc).toContain('Save & Speak First Product');
    expect(onboardingSrc).toContain('Save & View Dashboard');
    // Ensure buttons specify type="button" so no accidental GET /onboarding form submission occurs
    expect(onboardingSrc).not.toMatch(/<BrutalistButton(?![^>]*type="button")/);
  });
});
