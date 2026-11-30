import http from 'node:http';
import { describe, expect, it } from 'vitest';
import apiApp from '../api/index.ts';
import {
  costCalculationSchema,
  inventoryPatchSchema,
  marketingPatchSchema,
  productMaterialSchema,
  productSchema,
  saleSchema,
  supplierMaterialAddSchema,
  supplierSchema,
} from '../src/validators/schemas.ts';

async function requestJson(
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<{ status: number; json: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const server = apiApp.listen(0, '127.0.0.1', async () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        server.close();
        reject(new Error('Invalid server address'));
        return;
      }
      try {
        const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
          method,
          headers: {
            'Content-Type': 'application/json',
            ...headers,
          },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        const json = (await res.json()) as Record<string, unknown>;
        resolve({ status: res.status, json });
      } catch (err) {
        reject(err);
      } finally {
        server.close();
      }
    });
  });
}

describe('Live 35-Table Schema Validation & Express Route Guards', () => {
  it('enforces live PostgreSQL CHECK constraints in Zod validators', () => {
    // products.status must be active | inactive | archived (not needs_price_review)
    expect(
      productSchema.safeParse({
        name: 'Brass Lamp',
        unitCost: 100,
        sellingPrice: 150,
        status: 'active',
      }).success,
    ).toBe(true);

    expect(
      productSchema.safeParse({
        name: 'Brass Lamp',
        unitCost: 100,
        sellingPrice: 150,
        status: 'needs_price_review',
      }).success,
    ).toBe(false);

    // suppliers.phone is NOT NULL in DB
    expect(
      supplierSchema.safeParse({
        name: 'Kumbakonam Foundry',
        phone: '',
      }).success,
    ).toBe(false);

    expect(
      supplierSchema.safeParse({
        name: 'Kumbakonam Foundry',
        phone: '+91 94431 21809',
      }).success,
    ).toBe(true);

    // Product materials & supplier materials
    expect(
      productMaterialSchema.safeParse({
        materialName: 'Solid Brass',
        quantity: 1.25,
        unit: 'kg',
        costPerUnit: 695,
      }).success,
    ).toBe(true);

    expect(
      supplierMaterialAddSchema.safeParse({
        supplierId: '33333333-3333-4333-8333-333333333301',
        materialName: 'Cotton Yarn',
        unit: 'kg',
        unitPrice: 240,
      }).success,
    ).toBe(true);

    // Inventory patch, sale, cost electricityCost, marketing patch
    expect(
      inventoryPatchSchema.safeParse({
        quantityAvailable: 25,
        minimumStockLevel: 5,
        movementType: 'adjustment',
      }).success,
    ).toBe(true);

    expect(
      saleSchema.safeParse({
        productId: '66666666-6666-4666-8666-666666666601',
        quantitySold: 2,
        channel: 'Direct Workshop',
        paymentMethod: 'upi',
      }).success,
    ).toBe(true);

    expect(
      costCalculationSchema.safeParse({
        productId: '66666666-6666-4666-8666-666666666601',
        batchQuantity: 10,
        rawMaterialCost: 5000,
        labourCost: 2000,
        electricityCost: 250,
        packagingCost: 300,
        transportationCost: 400,
        otherExpenses: 100,
      }).success,
    ).toBe(true);

    expect(
      marketingPatchSchema.safeParse({
        status: 'published',
        content: 'Updated WhatsApp broadcast copy',
      }).success,
    ).toBe(true);
  });

  it('serves public health, public-config, and demo workspace without exposing secrets', async () => {
    const health = await requestJson('GET', '/api/health');
    expect(health.status).toBe(200);
    expect(health.json.ok).toBe(true);
    const healthStr = JSON.stringify(health.json);
    expect(healthStr).not.toContain('sb_secret_');
    expect(healthStr).not.toContain('postgresql://');
    expect(healthStr).not.toContain('AIza');

    const pubConfig = await requestJson('GET', '/api/public-config');
    expect(pubConfig.status).toBe(200);
    expect(Object.keys(pubConfig.json)).toEqual([
      'supabaseUrl',
      'supabasePublishableKey',
      'appUrl',
      'mapsConfigured',
      'mapboxAccessToken',
    ]);
    expect(JSON.stringify(pubConfig.json)).not.toContain('SUPABASE_SECRET_KEY');

    const demo = await requestJson('GET', '/api/demo/workspace');
    expect(demo.status).toBe(200);
    expect(demo.json.isSampleData).toBe(true);
    expect(Array.isArray(demo.json.products)).toBe(true);

    const missingApi = await requestJson('GET', '/api/nonexistent-endpoint');
    expect(missingApi.status).toBe(404);
    expect(missingApi.json.error).toBe('API endpoint not found.');
  });

  it('rejects unauthenticated requests across all protected business, AI, and storage routes', async () => {
    const protectedEndpoints: Array<[string, string, unknown?]> = [
      ['GET', '/api/me'],
      ['GET', '/api/workspace'],
      ['POST', '/api/products', { name: 'Test', unitCost: 10, sellingPrice: 20 }],
      ['POST', '/api/suppliers', { name: 'Sup', phone: '9876543210' }],
      ['POST', '/api/inventory', { materialName: 'Brass', quantityAvailable: 5 }],
      ['POST', '/api/sales', { productId: '66666666-6666-4666-8666-666666666601', quantitySold: 1 }],
      ['POST', '/api/assistant/turn', { message: 'Hello' }],
      ['POST', '/api/assistant/transcribe', { base64Audio: 'AA==' }],
      ['POST', '/api/assistant/tts', { text: 'Hello' }],
      ['GET', '/api/storage/documents'],
      ['GET', '/api/storage/signed-url?bucket=product-images&path=foo/bar.png'],
      ['DELETE', '/api/storage/object', { bucket: 'product-images', storagePath: 'foo/bar.png' }],
    ];

    for (const [method, endpoint, body] of protectedEndpoints) {
      const res = await requestJson(method, endpoint, body);
      expect([401, 503], `${method} ${endpoint} must reject unauthenticated callers`).toContain(
        res.status,
      );
      expect(res.status).not.toBe(200);
      expect(res.status).not.toBe(201);
    }
  });
});
