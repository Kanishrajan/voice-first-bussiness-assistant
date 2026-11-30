import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { assertBusinessAccess, hasAllowedRole } from '../src/server/middleware/auth.ts';

describe('Business Isolation, RBAC & Secret Boundary Tests', () => {
  const businessA = '11111111-1111-4111-8111-111111111111';
  const businessB = '99999999-9999-4999-8999-999999999999';

  it('allows access when record belongs to the authenticated user business', () => {
    expect(() => assertBusinessAccess(businessA, businessA)).not.toThrow();
  });

  it('denies cross-business record access with 403 Forbidden', () => {
    expect(() => assertBusinessAccess(businessB, businessA)).toThrow(
      /Forbidden: You do not have access to another business/,
    );
  });

  it('denies access when user has no active business workspace', () => {
    expect(() => assertBusinessAccess(businessA, null)).toThrow(
      /No active business workspace/,
    );
  });

  it('enforces RBAC role permissions correctly', () => {
    expect(hasAllowedRole('owner', ['owner', 'manager'])).toBe(true);
    expect(hasAllowedRole('staff', ['owner', 'manager'])).toBe(false);
    expect(hasAllowedRole('employee', ['owner', 'manager'])).toBe(false);
    expect(hasAllowedRole('employee', ['owner', 'manager', 'employee', 'staff'])).toBe(true);
    expect(hasAllowedRole('manager', ['owner', 'manager', 'staff'])).toBe(true);
    expect(hasAllowedRole(null, ['owner'])).toBe(false);
  });

  it('ensures server-only secrets and server modules are never imported or accessed in frontend client code', () => {
    const clientDirs = ['src/features', 'src/components', 'src/lib/supabase/client.ts', 'src/lib/auth'];
    const forbiddenPatterns = [
      'process.env.SUPABASE_SECRET_KEY',
      'import.meta.env.SUPABASE_SECRET_KEY',
      'process.env.SUPABASE_SERVICE_ROLE_KEY',
      'import.meta.env.SUPABASE_SERVICE_ROLE_KEY',
      'process.env.DATABASE_URL',
      'import.meta.env.DATABASE_URL',
      'process.env.GEMINI_API_KEY',
      'import.meta.env.GEMINI_API_KEY',
      'supabase/server',
      '@google/genai',
    ];

    function scan(target: string) {
      const full = path.resolve(process.cwd(), target);
      if (!fs.existsSync(full)) return;
      const stat = fs.statSync(full);
      if (stat.isDirectory()) {
        for (const entry of fs.readdirSync(full)) {
          scan(path.join(target, entry));
        }
      } else if (target.endsWith('.ts') || target.endsWith('.tsx')) {
        const content = fs.readFileSync(full, 'utf8');
        for (const pattern of forbiddenPatterns) {
          expect(content, `${target} must never reference ${pattern}`).not.toContain(pattern);
        }
      }
    }

    clientDirs.forEach(scan);
  });

  it('verifies RLS is enabled on every business-owned table in SQL migration 0001', () => {
    const rlsSql = fs.readFileSync(
      path.resolve(process.cwd(), 'src/db/migrations/0001_rls_and_storage.sql'),
      'utf8',
    );
    const tables = [
      'profiles',
      'businesses',
      'business_members',
      'suppliers',
      'inventory',
      'supplier_materials',
      'material_prices',
      'products',
      'product_images',
      'product_materials',
      'cost_records',
      'pricing_recommendations',
      'sales_records',
      'conversations',
      'conversation_messages',
      'voice_transcripts',
      'marketing_contents',
      'catalogues',
      'catalogue_products',
      'notifications',
      'audit_logs',
    ];
    for (const tbl of tables) {
      expect(rlsSql).toContain(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`);
    }
    expect(rlsSql).toContain("'product-images'");
    expect(rlsSql).toContain("'business-documents'");
  });
});
