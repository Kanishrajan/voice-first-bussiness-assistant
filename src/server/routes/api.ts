import { Router } from 'express';
import { and, eq } from 'drizzle-orm';
import crypto from 'node:crypto';
import { getDb, getMissingDatabaseEnvVars, isDatabaseConfigured } from '../../db/index.ts';
import {
  businesses,
  businessMembers,
  catalogueProducts,
  catalogues,
  conversationMessages,
  conversations,
  costRecords,
  inventory,
  marketingContents,
  materialPrices,
  notifications,
  pricingRecommendations,
  productImages,
  products,
  profiles,
  salesRecords,
  supplierMaterials,
  suppliers,
  voiceTranscripts,
} from '../../db/schema.ts';
import {
  createSupabaseAdminClient,
  getMissingServerSupabaseEnvVars,
  getPublicSupabasePublishableKey,
  getPublicSupabaseUrl,
  isServerSupabaseConfigured,
} from '../../lib/supabase/server.ts';
import {
  assertBusinessAccess,
  requireAuth,
  requireBusinessRole,
} from '../middleware/auth.ts';
import { rateLimit } from '../middleware/rateLimit.ts';
import {
  getBusinessById,
  getBusinessCatalogues,
  getBusinessConversations,
  getBusinessCostAndPricing,
  getBusinessInventory,
  getBusinessMarketing,
  getBusinessProducts,
  getBusinessSalesAndAnalytics,
  getBusinessSuppliers,
  getSingleProduct,
  getUserBusinesses,
  logAudit,
} from '../repositories/businessRepo.ts';
import {
  calculateCostBreakdown,
  calculatePricingRecommendation,
  calculateSupplierPriceImpact,
} from '../services/pricing.ts';
import {
  generateMarketingCopy,
  generateSpeechWav,
  getMissingGeminiEnvVars,
  processVoiceBusinessTurn,
  transcribeAudioBuffer,
} from '../services/gemini.ts';
import {
  approvePricingSchema,
  assistantTurnSchema,
  businessSchema,
  catalogueSchema,
  costCalculationSchema,
  inventorySchema,
  marketingGenerateSchema,
  productSchema,
  supplierPriceUpdateSchema,
  supplierSchema,
} from '../../validators/schemas.ts';
import {
  DEMO_BUSINESS,
  DEMO_INVENTORY,
  DEMO_MARKETING,
  DEMO_PRODUCTS,
  DEMO_RECOMMENDATIONS,
  DEMO_SALES,
  DEMO_SUPPLIERS,
} from '../data/demoData.ts';

export const apiRouter = Router();

const aiRateLimit = rateLimit({ windowMs: 60_000, maxRequests: 25, keyPrefix: 'ai' });

// 1. Health & Integration Diagnostics (never exposes secret values)
apiRouter.get('/health', (_req, res) => {
  const missingSupabase = getMissingServerSupabaseEnvVars();
  const missingDb = getMissingDatabaseEnvVars();
  const missingGemini = getMissingGeminiEnvVars();

  res.json({
    ok: true,
    integrations: {
      supabaseBrowser: Boolean(getPublicSupabaseUrl() && getPublicSupabasePublishableKey()),
      supabaseServer: isServerSupabaseConfigured(),
      database: isDatabaseConfigured(),
      geminiAi: missingGemini.length === 0,
      mapsProvider: Boolean(process.env.MAPBOX_ACCESS_TOKEN || process.env.GOOGLE_MAPS_API_KEY),
    },
    missingEnvVars: Array.from(new Set([...missingSupabase, ...missingDb, ...missingGemini])),
  });
});

// 2. Public Supabase Config (strictly public URL + publishable key + public app URL only)
apiRouter.get('/public-config', (_req, res) => {
  res.json({
    supabaseUrl: getPublicSupabaseUrl(),
    supabasePublishableKey: getPublicSupabasePublishableKey(),
    appUrl:
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.APP_URL ||
      '',
    mapsConfigured: Boolean(process.env.MAPBOX_ACCESS_TOKEN || process.env.GOOGLE_MAPS_API_KEY),
  });
});

// 3. Clearly-labelled Demo Preview Dataset (read-only sample data for Madurai Handcraft Works)
apiRouter.get('/demo/workspace', (_req, res) => {
  res.json({
    isSampleData: true,
    notice:
      'Viewing read-only sample demonstration data for Madurai Handcraft Works. Sign in with Supabase to create and persist your own business records.',
    business: DEMO_BUSINESS,
    products: DEMO_PRODUCTS,
    suppliers: DEMO_SUPPLIERS,
    inventory: DEMO_INVENTORY,
    sales: DEMO_SALES,
    recommendations: DEMO_RECOMMENDATIONS,
    marketing: DEMO_MARKETING,
  });
});

// 4. Public Catalogue Share Endpoint (privacy-safe)
apiRouter.get('/public/catalogues/:slug', async (req, res) => {
  if (!isDatabaseConfigured()) {
    if (req.params.slug === 'madurai-handcraft-sample-2026') {
      return res.json({
        isSampleData: true,
        catalogue: {
          title: 'Madurai Heritage Collection 2026 (Sample)',
          subtitle: 'Hand-cast brass lamps, Sungudi cotton sarees, and Vilachery terracotta',
          slug: 'madurai-handcraft-sample-2026',
          styleVariant: 'brutalist_grid',
          includeContactInfo: true,
          includeBusinessAddress: false,
        },
        business: {
          name: DEMO_BUSINESS.name,
          city: DEMO_BUSINESS.city,
          state: DEMO_BUSINESS.state,
          phone: DEMO_BUSINESS.phone,
          email: DEMO_BUSINESS.email,
        },
        products: DEMO_PRODUCTS,
      });
    }
    return res.status(503).json({
      error: 'Database not configured.',
      missingEnvVars: getMissingDatabaseEnvVars(),
    });
  }

  try {
    const db = getDb();
    const [cat] = await db
      .select()
      .from(catalogues)
      .where(and(eq(catalogues.slug, req.params.slug), eq(catalogues.isPublic, true)))
      .limit(1);

    if (!cat) {
      return res.status(404).json({ error: 'Catalogue not found or is set to private.' });
    }

    const biz = await getBusinessById(cat.businessId);
    if (!biz) {
      return res.status(404).json({ error: 'Business not found.' });
    }

    const links = await db
      .select()
      .from(catalogueProducts)
      .where(eq(catalogueProducts.catalogueId, cat.id));

    const allBizProducts = await getBusinessProducts(cat.businessId);
    const linkedProducts = allBizProducts.filter((p) =>
      links.some((l) => l.productId === p.id),
    );

    await db
      .update(catalogues)
      .set({ viewCount: cat.viewCount + 1 })
      .where(eq(catalogues.id, cat.id));

    return res.json({
      isSampleData: cat.isSampleData,
      catalogue: cat,
      business: {
        name: biz.name,
        category: biz.category,
        city: biz.city,
        state: biz.state,
        phone: cat.includeContactInfo ? biz.phone : null,
        email: cat.includeContactInfo ? biz.email : null,
        address: cat.includeBusinessAddress && biz.locationConsent ? biz.address : null,
      },
      products: linkedProducts.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        description: p.description,
        materialsSummary: p.materialsSummary,
        sellingPrice: p.sellingPrice,
        images: p.images,
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Server error' });
  }
});

// 5. Authenticated User Context & Onboarding
apiRouter.get('/me', requireAuth, async (req, res) => {
  try {
    const ctx = req.authContext!;
    const db = getDb();
    const [profile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, ctx.userId))
      .limit(1);

    const memberships = await getUserBusinesses(ctx.userId);
    const activeBusiness = ctx.businessId ? await getBusinessById(ctx.businessId) : null;

    return res.json({
      user: {
        id: ctx.userId,
        email: ctx.email,
        fullName: profile?.fullName || ctx.fullName,
        preferredLanguage: profile?.preferredLanguage || 'ta-en',
        onboardingCompleted: profile?.onboardingCompleted ?? false,
        voiceConsentGiven: profile?.voiceConsentGiven ?? false,
      },
      businesses: memberships,
      activeBusiness,
      role: ctx.role,
    });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load profile' });
  }
});

apiRouter.patch('/me/profile', requireAuth, async (req, res) => {
  try {
    const ctx = req.authContext!;
    const db = getDb();
    const { fullName, phone, preferredLanguage, onboardingCompleted, voiceConsentGiven } = req.body ?? {};

    const updatePayload: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof fullName === 'string') updatePayload.fullName = fullName.trim().slice(0, 120);
    if (typeof phone === 'string') updatePayload.phone = phone.trim().slice(0, 30);
    if (typeof preferredLanguage === 'string') updatePayload.preferredLanguage = preferredLanguage;
    if (typeof onboardingCompleted === 'boolean') updatePayload.onboardingCompleted = onboardingCompleted;
    if (typeof voiceConsentGiven === 'boolean') {
      updatePayload.voiceConsentGiven = voiceConsentGiven;
      if (voiceConsentGiven) updatePayload.voiceConsentAt = new Date();
    }

    const [updated] = await db
      .update(profiles)
      .set(updatePayload)
      .where(eq(profiles.id, ctx.userId))
      .returning();

    return res.json({ profile: updated });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update profile' });
  }
});

apiRouter.post('/businesses', requireAuth, async (req, res) => {
  const parsed = businessSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid business details' });
  }

  try {
    const ctx = req.authContext!;
    const db = getDb();
    const data = parsed.data;

    const [created] = await db
      .insert(businesses)
      .values({
        ownerId: ctx.userId,
        name: data.name,
        businessType: data.businessType,
        category: data.category,
        description: data.description ?? null,
        city: data.city ?? null,
        state: data.state ?? 'Tamil Nadu',
        address: data.locationConsent ? (data.address ?? null) : null,
        latitude: data.locationConsent && data.latitude != null ? String(data.latitude) : null,
        longitude: data.locationConsent && data.longitude != null ? String(data.longitude) : null,
        locationConsent: data.locationConsent,
        phone: data.phone ?? null,
        email: data.email || null,
        preferredLanguage: data.preferredLanguage,
        isSampleData: false,
      })
      .returning();

    await db.insert(businessMembers).values({
      businessId: created.id,
      userId: ctx.userId,
      role: 'owner',
      invitedBy: ctx.userId,
    });

    await db
      .update(profiles)
      .set({ onboardingCompleted: true, preferredLanguage: data.preferredLanguage, updatedAt: new Date() })
      .where(eq(profiles.id, ctx.userId));

    await logAudit({
      businessId: created.id,
      userId: ctx.userId,
      action: 'CREATE_BUSINESS',
      entityType: 'business',
      entityId: created.id,
      ipAddress: req.ip,
    });

    return res.status(201).json({ business: created });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create business' });
  }
});

apiRouter.patch(
  '/business',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'administrator']),
  async (req, res) => {
    const parsed = businessSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const data = parsed.data;

      const [updated] = await db
        .update(businesses)
        .set({
          name: data.name,
          businessType: data.businessType,
          category: data.category,
          description: data.description ?? null,
          city: data.city ?? null,
          state: data.state ?? 'Tamil Nadu',
          address: data.locationConsent ? (data.address ?? null) : null,
          latitude: data.locationConsent && data.latitude != null ? String(data.latitude) : null,
          longitude: data.locationConsent && data.longitude != null ? String(data.longitude) : null,
          locationConsent: data.locationConsent,
          phone: data.phone ?? null,
          email: data.email || null,
          preferredLanguage: data.preferredLanguage,
          updatedAt: new Date(),
        })
        .where(eq(businesses.id, ctx.businessId!))
        .returning();

      await logAudit({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action: 'UPDATE_BUSINESS',
        entityType: 'business',
        entityId: ctx.businessId,
        ipAddress: req.ip,
      });

      return res.json({ business: updated });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Update failed' });
    }
  },
);

// 6. Full Authenticated Workspace Read (strictly scoped to req.authContext.businessId)
apiRouter.get(
  '/workspace',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'staff', 'administrator']),
  async (req, res) => {
    try {
      const businessId = req.authContext!.businessId!;
      const [
        business,
        productsList,
        supplierBundle,
        inventoryList,
        costPricingBundle,
        salesBundle,
        conversationBundle,
        marketingList,
        cataloguesList,
      ] = await Promise.all([
        getBusinessById(businessId),
        getBusinessProducts(businessId),
        getBusinessSuppliers(businessId),
        getBusinessInventory(businessId),
        getBusinessCostAndPricing(businessId),
        getBusinessSalesAndAnalytics(businessId),
        getBusinessConversations(businessId),
        getBusinessMarketing(businessId),
        getBusinessCatalogues(businessId),
      ]);

      return res.json({
        isSampleData: business?.isSampleData ?? false,
        business,
        role: req.authContext!.role,
        products: productsList,
        suppliers: supplierBundle.suppliers,
        priceHistory: supplierBundle.priceHistory,
        inventory: inventoryList,
        costRecords: costPricingBundle.costRecords,
        recommendations: costPricingBundle.recommendations,
        sales: salesBundle.sales,
        notifications: salesBundle.notifications,
        conversations: conversationBundle.conversations,
        voiceTranscripts: conversationBundle.transcripts,
        marketing: marketingList,
        catalogues: cataloguesList,
      });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Workspace fetch failed' });
    }
  },
);

// 7. Products CRUD (Business-Isolated)
apiRouter.post(
  '/products',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'staff', 'administrator']),
  async (req, res) => {
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product data' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const d = parsed.data;

      const [created] = await db
        .insert(products)
        .values({
          businessId: ctx.businessId!,
          name: d.name,
          sku: d.sku ?? null,
          category: d.category,
          description: d.description ?? null,
          productionMethod: d.productionMethod ?? null,
          craftsmanshipNotes: d.craftsmanshipNotes ?? null,
          materialsSummary: d.materialsSummary ?? null,
          unitCost: String(d.unitCost),
          sellingPrice: String(d.sellingPrice),
          stockQuantity: d.stockQuantity,
          estimatedProductionHours:
            d.estimatedProductionHours != null ? String(d.estimatedProductionHours) : null,
          primarySupplierId: d.primarySupplierId ?? null,
          status: d.status,
          createdViaVoice: d.createdViaVoice,
          isSampleData: false,
        })
        .returning();

      await logAudit({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action: 'CREATE_PRODUCT',
        entityType: 'product',
        entityId: created.id,
        ipAddress: req.ip,
      });

      return res.status(201).json({
        product: {
          ...created,
          unitCost: Number(created.unitCost),
          sellingPrice: Number(created.sellingPrice),
          images: [],
        },
      });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save product' });
    }
  },
);

apiRouter.patch(
  '/products/:id',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'administrator']),
  async (req, res) => {
    const parsed = productSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product update' });
    }
    try {
      const ctx = req.authContext!;
      const existing = await getSingleProduct(ctx.businessId!, req.params.id);
      if (!existing) {
        return res.status(404).json({ error: 'Product not found in your business workspace.' });
      }
      assertBusinessAccess(existing.businessId, ctx.businessId);

      const db = getDb();
      const d = parsed.data;
      const [updated] = await db
        .update(products)
        .set({
          ...(d.name !== undefined ? { name: d.name } : {}),
          ...(d.sku !== undefined ? { sku: d.sku } : {}),
          ...(d.category !== undefined ? { category: d.category } : {}),
          ...(d.description !== undefined ? { description: d.description } : {}),
          ...(d.productionMethod !== undefined ? { productionMethod: d.productionMethod } : {}),
          ...(d.craftsmanshipNotes !== undefined ? { craftsmanshipNotes: d.craftsmanshipNotes } : {}),
          ...(d.materialsSummary !== undefined ? { materialsSummary: d.materialsSummary } : {}),
          ...(d.unitCost !== undefined ? { unitCost: String(d.unitCost) } : {}),
          ...(d.sellingPrice !== undefined ? { sellingPrice: String(d.sellingPrice) } : {}),
          ...(d.stockQuantity !== undefined ? { stockQuantity: d.stockQuantity } : {}),
          ...(d.status !== undefined ? { status: d.status } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(products.id, req.params.id), eq(products.businessId, ctx.businessId!)))
        .returning();

      return res.json({
        product: {
          ...updated,
          unitCost: Number(updated.unitCost),
          sellingPrice: Number(updated.sellingPrice),
        },
      });
    } catch (err) {
      const status = (err as Error & { statusCode?: number }).statusCode || 500;
      return res.status(status).json({ error: err instanceof Error ? err.message : 'Update failed' });
    }
  },
);

apiRouter.delete(
  '/products/:id',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'administrator']),
  async (req, res) => {
    try {
      const ctx = req.authContext!;
      const existing = await getSingleProduct(ctx.businessId!, req.params.id);
      if (!existing) {
        return res.status(404).json({ error: 'Product not found in your business workspace.' });
      }
      assertBusinessAccess(existing.businessId, ctx.businessId);

      const db = getDb();
      await db
        .delete(products)
        .where(and(eq(products.id, req.params.id), eq(products.businessId, ctx.businessId!)));

      await logAudit({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action: 'DELETE_PRODUCT',
        entityType: 'product',
        entityId: req.params.id,
        ipAddress: req.ip,
      });

      return res.json({ deleted: true, id: req.params.id });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Delete failed' });
    }
  },
);

// 8. Suppliers & Price Change Ripple Engine
apiRouter.post(
  '/suppliers',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'administrator']),
  async (req, res) => {
    const parsed = supplierSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid supplier data' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const d = parsed.data;

      const [sup] = await db
        .insert(suppliers)
        .values({
          businessId: ctx.businessId!,
          name: d.name,
          contactName: d.contactName ?? null,
          phone: d.phone ?? null,
          email: d.email || null,
          city: d.city ?? null,
          state: d.state ?? null,
          address: d.address ?? null,
          latitude: d.latitude != null ? String(d.latitude) : null,
          longitude: d.longitude != null ? String(d.longitude) : null,
          notes: d.notes ?? null,
          isSampleData: false,
        })
        .returning();

      if (d.initialMaterial) {
        await db.insert(supplierMaterials).values({
          businessId: ctx.businessId!,
          supplierId: sup.id,
          materialName: d.initialMaterial.materialName,
          unit: d.initialMaterial.unit,
          previousPrice: String(d.initialMaterial.currentPrice),
          currentPrice: String(d.initialMaterial.currentPrice),
          currency: 'INR',
        });
      }

      return res.status(201).json({ supplier: sup });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create supplier' });
    }
  },
);

apiRouter.post(
  '/suppliers/price-update',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'administrator']),
  async (req, res) => {
    const parsed = supplierPriceUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid price update' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const d = parsed.data;

      const [supMat] = await db
        .select()
        .from(supplierMaterials)
        .where(
          and(
            eq(supplierMaterials.id, d.supplierMaterialId),
            eq(supplierMaterials.businessId, ctx.businessId!),
          ),
        )
        .limit(1);

      if (!supMat) {
        return res.status(404).json({ error: 'Supplier material not found in your business.' });
      }

      const oldPrice = Number(supMat.currentPrice);
      const newPrice = d.newPrice;
      const pctChange = oldPrice > 0 ? Number((((newPrice - oldPrice) / oldPrice) * 100).toFixed(2)) : 0;

      await db
        .update(supplierMaterials)
        .set({
          previousPrice: String(oldPrice),
          currentPrice: String(newPrice),
          lastUpdatedAt: new Date(),
        })
        .where(eq(supplierMaterials.id, supMat.id));

      await db.insert(materialPrices).values({
        businessId: ctx.businessId!,
        supplierMaterialId: supMat.id,
        oldPrice: String(oldPrice),
        newPrice: String(newPrice),
        percentageChange: String(pctChange),
        recordedBy: ctx.userId,
        reason: d.reason || 'Supplier rate revision',
      });

      // Identify affected products linked to this supplier
      const affectedProducts = await db
        .select()
        .from(products)
        .where(
          and(
            eq(products.businessId, ctx.businessId!),
            eq(products.primarySupplierId, supMat.supplierId),
          ),
        );

      const generatedRecs = [];
      for (const prod of affectedProducts) {
        const currentUnitCost = Number(prod.unitCost);
        const currentSelling = Number(prod.sellingPrice);
        const impact = calculateSupplierPriceImpact({
          oldMaterialPrice: oldPrice,
          newMaterialPrice: newPrice,
          materialQuantityPerBatch: 1,
          otherBatchCosts: Math.max(0, currentUnitCost - oldPrice),
          batchQuantity: 1,
          currentSellingPrice: currentSelling,
        });

        await db
          .update(products)
          .set({
            unitCost: String(impact.newUnitCost),
            status: 'needs_price_review',
            updatedAt: new Date(),
          })
          .where(eq(products.id, prod.id));

        const [rec] = await db
          .insert(pricingRecommendations)
          .values({
            businessId: ctx.businessId!,
            productId: prod.id,
            method: 'target_margin',
            targetMarginPercent: '35',
            unitCost: String(impact.newUnitCost),
            suggestedSellingPrice: String(impact.suggestedNewSellingPrice),
            expectedProfitPerUnit: String(
              Number((impact.suggestedNewSellingPrice - impact.newUnitCost).toFixed(2)),
            ),
            effectiveMarginPercent: '35',
            triggerReason: `${supMat.materialName} changed ${pctChange >= 0 ? '+' : ''}${pctChange}% (₹${oldPrice} -> ₹${newPrice})`,
            status: 'pending_approval',
          })
          .returning();

        generatedRecs.push({ rec, impact, productName: prod.name });
      }

      if (generatedRecs.length > 0) {
        await db.insert(notifications).values({
          businessId: ctx.businessId!,
          type: 'price_alert',
          title: `Material price update affects ${generatedRecs.length} product(s)`,
          message: `${supMat.materialName} updated to ₹${newPrice}. Review suggested prices before publishing.`,
          actionUrl: '/pricing-engine',
        });
      }

      return res.json({
        oldPrice,
        newPrice,
        percentageChange: pctChange,
        affectedRecommendations: generatedRecs,
      });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Price update failed' });
    }
  },
);

// 9. Inventory Management
apiRouter.post(
  '/inventory',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'staff', 'administrator']),
  async (req, res) => {
    const parsed = inventorySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid inventory item' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const d = parsed.data;
      const [created] = await db
        .insert(inventory)
        .values({
          businessId: ctx.businessId!,
          materialName: d.materialName,
          unit: d.unit,
          quantityAvailable: String(d.quantityAvailable),
          minimumStockLevel: String(d.minimumStockLevel),
          purchasePrice: String(d.purchasePrice),
          supplierId: d.supplierId ?? null,
          notes: d.notes ?? null,
          isSampleData: false,
        })
        .returning();

      if (d.quantityAvailable <= d.minimumStockLevel) {
        await db.insert(notifications).values({
          businessId: ctx.businessId!,
          type: 'low_stock',
          title: `Low stock: ${d.materialName}`,
          message: `Available ${d.quantityAvailable} ${d.unit} is at or below minimum ${d.minimumStockLevel} ${d.unit}.`,
          actionUrl: '/inventory',
        });
      }

      return res.status(201).json({ item: created });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Inventory save failed' });
    }
  },
);

// 10. Cost Calculation & Pricing Recommendations (Approval-gated)
apiRouter.post(
  '/pricing/calculate',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'administrator']),
  async (req, res) => {
    const parsed = costCalculationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid cost inputs' });
    }
    try {
      const ctx = req.authContext!;
      const d = parsed.data;
      const prod = await getSingleProduct(ctx.businessId!, d.productId);
      if (!prod) {
        return res.status(404).json({ error: 'Product not found in your business workspace.' });
      }

      const cost = calculateCostBreakdown(d);
      const pricing = calculatePricingRecommendation({
        unitCost: cost.unitCost,
        batchQuantity: d.batchQuantity,
        method: d.method,
        markupPercent: d.markupPercent,
        targetMarginPercent: d.targetMarginPercent,
      });

      const db = getDb();
      const [savedCost] = await db
        .insert(costRecords)
        .values({
          businessId: ctx.businessId!,
          productId: prod.id,
          batchQuantity: cost.batchQuantity,
          rawMaterialCost: String(cost.rawMaterialCost),
          labourCost: String(cost.labourCost),
          packagingCost: String(cost.packagingCost),
          transportationCost: String(cost.transportationCost),
          otherExpenses: String(cost.otherExpenses),
          totalBatchCost: String(cost.totalBatchCost),
          unitCost: String(cost.unitCost),
          currency: 'INR',
          notes: d.notes ?? null,
          createdBy: ctx.userId,
        })
        .returning();

      const [savedRec] = await db
        .insert(pricingRecommendations)
        .values({
          businessId: ctx.businessId!,
          productId: prod.id,
          costRecordId: savedCost.id,
          method: d.method,
          markupPercent: d.markupPercent != null ? String(d.markupPercent) : null,
          targetMarginPercent: d.targetMarginPercent != null ? String(d.targetMarginPercent) : null,
          unitCost: String(cost.unitCost),
          suggestedSellingPrice: String(pricing.suggestedSellingPrice),
          expectedProfitPerUnit: String(pricing.expectedProfitPerUnit),
          effectiveMarginPercent: String(pricing.effectiveMarginPercent),
          triggerReason: 'Manual cost & margin calculation (awaiting approval)',
          status: 'pending_approval',
        })
        .returning();

      return res.status(201).json({
        costBreakdown: cost,
        pricing,
        recommendationId: savedRec.id,
      });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Calculation failed' });
    }
  },
);

apiRouter.post(
  '/pricing/approve',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'administrator']),
  async (req, res) => {
    const parsed = approvePricingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Explicit user confirmation is required before updating product selling price.',
      });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const [rec] = await db
        .select()
        .from(pricingRecommendations)
        .where(
          and(
            eq(pricingRecommendations.id, parsed.data.recommendationId),
            eq(pricingRecommendations.businessId, ctx.businessId!),
          ),
        )
        .limit(1);

      if (!rec) {
        return res.status(404).json({ error: 'Recommendation not found in your business workspace.' });
      }

      await db
        .update(pricingRecommendations)
        .set({
          status: 'approved',
          approvedBy: ctx.userId,
          approvedAt: new Date(),
        })
        .where(eq(pricingRecommendations.id, rec.id));

      const [updatedProduct] = await db
        .update(products)
        .set({
          unitCost: rec.unitCost,
          sellingPrice: String(parsed.data.approvedSellingPrice),
          status: 'active',
          updatedAt: new Date(),
        })
        .where(and(eq(products.id, rec.productId), eq(products.businessId, ctx.businessId!)))
        .returning();

      await logAudit({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action: 'APPROVE_PRICE_CHANGE',
        entityType: 'product',
        entityId: rec.productId,
        metadata: { approvedSellingPrice: parsed.data.approvedSellingPrice },
        ipAddress: req.ip,
      });

      return res.json({ approved: true, product: updatedProduct });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Approval failed' });
    }
  },
);

// 11. Sales Recording
apiRouter.post(
  '/sales',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'staff', 'administrator']),
  async (req, res) => {
    try {
      const ctx = req.authContext!;
      const { productId, quantitySold, channel } = req.body ?? {};
      const qty = Number(quantitySold);
      if (!productId || !Number.isInteger(qty) || qty <= 0) {
        return res.status(400).json({ error: 'Valid productId and positive quantitySold required.' });
      }
      const prod = await getSingleProduct(ctx.businessId!, productId);
      if (!prod) {
        return res.status(404).json({ error: 'Product not found in your business.' });
      }

      const unitPrice = Number(prod.sellingPrice);
      const unitCost = Number(prod.unitCost);
      const totalRevenue = Number((unitPrice * qty).toFixed(2));
      const estimatedCost = Number((unitCost * qty).toFixed(2));
      const estimatedProfit = Number((totalRevenue - estimatedCost).toFixed(2));

      const db = getDb();
      const [sale] = await db
        .insert(salesRecords)
        .values({
          businessId: ctx.businessId!,
          productId: prod.id,
          quantitySold: qty,
          unitSellingPrice: String(unitPrice),
          totalRevenue: String(totalRevenue),
          estimatedCost: String(estimatedCost),
          estimatedProfit: String(estimatedProfit),
          channel: typeof channel === 'string' && channel.trim() ? channel.trim() : 'Direct Workshop',
          isSampleData: false,
        })
        .returning();

      await db
        .update(products)
        .set({ stockQuantity: Math.max(0, prod.stockQuantity - qty), updatedAt: new Date() })
        .where(eq(products.id, prod.id));

      return res.status(201).json({ sale });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to record sale' });
    }
  },
);

// 12. VoiceFirst AI Assistant (Gemini 4 Hydrogen + Gemini 3.5 Transcribe + Gemini 3.8 TTS)
apiRouter.post('/assistant/turn', aiRateLimit, requireAuth, requireBusinessRole(), async (req, res) => {
  const parsed = assistantTurnSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid assistant request' });
  }
  if (getMissingGeminiEnvVars().length > 0) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server.',
      missingEnvVars: ['GEMINI_API_KEY'],
    });
  }

  try {
    const ctx = req.authContext!;
    const db = getDb();
    const d = parsed.data;
    const biz = await getBusinessById(ctx.businessId!);

    let convId = d.conversationId;
    if (!convId) {
      const [newConv] = await db
        .insert(conversations)
        .values({
          businessId: ctx.businessId!,
          userId: ctx.userId,
          title: `Voice Session — ${new Date().toLocaleDateString('en-IN')}`,
          language: d.language,
          mode: 'voice',
          workflowStep: d.workflowStep,
        })
        .returning();
      convId = newConv.id;
    }

    await db.insert(conversationMessages).values({
      businessId: ctx.businessId!,
      conversationId: convId,
      role: 'user',
      content: d.message,
      language: d.language,
    });

    if (d.voiceConsentGranted) {
      await db.insert(voiceTranscripts).values({
        businessId: ctx.businessId!,
        conversationId: convId,
        userId: ctx.userId,
        language: d.language,
        rawTranscript: d.message,
        consentGranted: true,
      });
    }

    const aiResult = await processVoiceBusinessTurn({
      message: d.message,
      language: d.language,
      workflowStep: d.workflowStep,
      history: d.history,
      businessName: biz?.name,
    });

    await db.insert(conversationMessages).values({
      businessId: ctx.businessId!,
      conversationId: convId,
      role: 'assistant',
      content: aiResult.reply,
      language: d.language,
      needsNumericConfirmation: aiResult.needsNumericConfirmation,
      interpretedAmountInr:
        aiResult.interpretedAmountInr != null ? String(aiResult.interpretedAmountInr) : null,
      amountConfirmed: false,
    });

    await db
      .update(conversations)
      .set({
        workflowStep: aiResult.nextWorkflowStep,
        extractedDraftJson: aiResult.extractedProduct,
        updatedAt: new Date(),
      })
      .where(and(eq(conversations.id, convId), eq(conversations.businessId, ctx.businessId!)));

    return res.json({
      conversationId: convId,
      ...aiResult,
    });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Voice assistant processing failed.',
    });
  }
});

apiRouter.post('/assistant/transcribe', aiRateLimit, requireAuth, async (req, res) => {
  if (getMissingGeminiEnvVars().length > 0) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured.',
      missingEnvVars: ['GEMINI_API_KEY'],
    });
  }
  try {
    const { base64Audio, mimeType, language } = req.body ?? {};
    if (typeof base64Audio !== 'string' || !base64Audio) {
      return res.status(400).json({ error: 'Audio payload required.' });
    }
    const allowedAudio = ['audio/webm', 'audio/wav', 'audio/mp3', 'audio/mpeg', 'audio/ogg'];
    const cleanMime = typeof mimeType === 'string' && allowedAudio.includes(mimeType.split(';')[0])
      ? mimeType.split(';')[0]
      : 'audio/webm';

    const transcript = await transcribeAudioBuffer({
      base64Audio,
      mimeType: cleanMime,
      language: typeof language === 'string' ? language : 'ta-en',
    });

    return res.json({ transcript });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Audio transcription failed.',
    });
  }
});

apiRouter.post('/assistant/tts', aiRateLimit, requireAuth, async (req, res) => {
  if (getMissingGeminiEnvVars().length > 0) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured.',
      missingEnvVars: ['GEMINI_API_KEY'],
    });
  }
  try {
    const { text, language } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Text is required for speech generation.' });
    }
    const audioBase64 = await generateSpeechWav({
      text: text.trim(),
      language: typeof language === 'string' ? language : 'ta-en',
    });
    return res.json({ audioBase64, mimeType: 'audio/wav' });
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'TTS generation failed.',
    });
  }
});

apiRouter.delete('/assistant/transcripts/:id', requireAuth, requireBusinessRole(), async (req, res) => {
  try {
    const ctx = req.authContext!;
    const db = getDb();
    await db
      .delete(voiceTranscripts)
      .where(
        and(
          eq(voiceTranscripts.id, req.params.id),
          eq(voiceTranscripts.businessId, ctx.businessId!),
        ),
      );
    return res.json({ deleted: true });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Delete failed' });
  }
});

// 13. AI Marketing Studio (Confirmed Facts Only)
apiRouter.post(
  '/marketing/generate',
  aiRateLimit,
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'staff', 'administrator']),
  async (req, res) => {
    const parsed = marketingGenerateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid marketing payload' });
    }
    if (getMissingGeminiEnvVars().length > 0) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured.',
        missingEnvVars: ['GEMINI_API_KEY'],
      });
    }

    try {
      const ctx = req.authContext!;
      const d = parsed.data;
      const biz = await getBusinessById(ctx.businessId!);

      let snapshot = d.productSnapshot;
      if (d.productId) {
        const prod = await getSingleProduct(ctx.businessId!, d.productId);
        if (!prod) {
          return res.status(404).json({ error: 'Product not found in your business workspace.' });
        }
        snapshot = {
          name: prod.name,
          category: prod.category,
          materialsSummary: prod.materialsSummary ?? undefined,
          productionMethod: prod.productionMethod ?? undefined,
          craftsmanshipNotes: prod.craftsmanshipNotes ?? undefined,
          sellingPrice: Number(prod.sellingPrice),
          description: prod.description ?? undefined,
        };
      }

      if (!snapshot) {
        return res.status(400).json({ error: 'Select a product before generating marketing content.' });
      }

      const generated = await generateMarketingCopy({
        productName: snapshot.name,
        category: snapshot.category,
        materialsSummary: snapshot.materialsSummary,
        productionMethod: snapshot.productionMethod,
        craftsmanshipNotes: snapshot.craftsmanshipNotes,
        sellingPrice: snapshot.sellingPrice,
        description: snapshot.description,
        channel: d.channel,
        language: d.language,
        tone: d.tone,
        length: d.length,
        businessName: biz?.name || 'Local Business',
      });

      const db = getDb();
      const [saved] = await db
        .insert(marketingContents)
        .values({
          businessId: ctx.businessId!,
          productId: d.productId ?? null,
          channel: d.channel,
          language: d.language,
          tone: d.tone,
          length: d.length,
          title: generated.title,
          content: generated.content,
          confirmedFactsOnly: true,
          isSaved: true,
          isSampleData: false,
          createdBy: ctx.userId,
        })
        .returning();

      return res.status(201).json({ marketingContent: saved });
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'Marketing generation failed.',
      });
    }
  },
);

// 14. Digital Product Catalogues
apiRouter.post(
  '/catalogues',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'administrator']),
  async (req, res) => {
    const parsed = catalogueSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid catalogue' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const d = parsed.data;
      const slugBase = d.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40);
      const slug = `${slugBase || 'catalogue'}-${crypto.randomBytes(3).toString('hex')}`;

      const [cat] = await db
        .insert(catalogues)
        .values({
          businessId: ctx.businessId!,
          title: d.title,
          subtitle: d.subtitle ?? null,
          slug,
          styleVariant: d.styleVariant,
          isPublic: d.isPublic,
          includeContactInfo: d.includeContactInfo,
          includeBusinessAddress: d.includeBusinessAddress,
          isSampleData: false,
        })
        .returning();

      for (let i = 0; i < d.productIds.length; i++) {
        const prod = await getSingleProduct(ctx.businessId!, d.productIds[i]);
        if (prod) {
          await db.insert(catalogueProducts).values({
            businessId: ctx.businessId!,
            catalogueId: cat.id,
            productId: prod.id,
            sortOrder: i,
          });
        }
      }

      return res.status(201).json({ catalogue: { ...cat, productIds: d.productIds } });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create catalogue' });
    }
  },
);

// 15. Private Supabase Storage Upload & Signed URL Access (Server-Only Secret Key + Business Isolation)
const ALLOWED_BUCKETS = new Set(['product-images', 'business-documents']);
const ALLOWED_MIME_TYPES: Record<string, string[]> = {
  'product-images': ['image/jpeg', 'image/png', 'image/webp'],
  'business-documents': ['application/pdf', 'image/jpeg', 'image/png'],
};
const MAX_SIZE_BYTES: Record<string, number> = {
  'product-images': 5 * 1024 * 1024,
  'business-documents': 10 * 1024 * 1024,
};

apiRouter.post(
  '/storage/upload',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'staff', 'administrator']),
  async (req, res) => {
    try {
      const ctx = req.authContext!;
      const { bucket, fileName, mimeType, base64Data, productId } = req.body ?? {};

      if (!ALLOWED_BUCKETS.has(bucket)) {
        return res.status(400).json({ error: 'Invalid storage bucket.' });
      }
      if (typeof mimeType !== 'string' || !ALLOWED_MIME_TYPES[bucket].includes(mimeType)) {
        return res.status(400).json({
          error: `Unsupported file type. Allowed for ${bucket}: ${ALLOWED_MIME_TYPES[bucket].join(', ')}`,
        });
      }
      if (typeof base64Data !== 'string' || !base64Data) {
        return res.status(400).json({ error: 'File payload required.' });
      }

      const buffer = Buffer.from(base64Data, 'base64');
      if (buffer.byteLength > MAX_SIZE_BYTES[bucket]) {
        return res.status(400).json({
          error: `File too large. Maximum size is ${Math.round(MAX_SIZE_BYTES[bucket] / (1024 * 1024))} MB.`,
        });
      }

      const ext = mimeType.split('/')[1] === 'jpeg' ? 'jpg' : mimeType.split('/')[1];
      const safeName = (typeof fileName === 'string' ? fileName : 'asset')
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 32);
      const storagePath = `${ctx.businessId}/${Date.now()}-${safeName || 'file'}.${ext}`;

      const supabaseAdmin = createSupabaseAdminClient();
      const { error: uploadErr } = await supabaseAdmin.storage
        .from(bucket)
        .upload(storagePath, buffer, {
          contentType: mimeType,
          upsert: false,
        });

      if (uploadErr) {
        return res.status(502).json({ error: uploadErr.message });
      }

      const { data: signedData, error: signErr } = await supabaseAdmin.storage
        .from(bucket)
        .createSignedUrl(storagePath, 3600);

      if (signErr) {
        return res.status(502).json({ error: signErr.message });
      }

      if (bucket === 'product-images' && typeof productId === 'string') {
        const prod = await getSingleProduct(ctx.businessId!, productId);
        if (prod) {
          const db = getDb();
          await db.insert(productImages).values({
            businessId: ctx.businessId!,
            productId: prod.id,
            storageBucket: bucket,
            storagePath,
            altText: prod.name,
            isPrimary: true,
            mimeType,
            sizeBytes: buffer.byteLength,
          });
        }
      }

      return res.status(201).json({
        bucket,
        storagePath,
        signedUrl: signedData.signedUrl,
        expiresInSeconds: 3600,
      });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Storage upload failed' });
    }
  },
);

apiRouter.get('/storage/signed-url', requireAuth, requireBusinessRole(), async (req, res) => {
  try {
    const ctx = req.authContext!;
    const bucket = String(req.query.bucket || '');
    const storagePath = String(req.query.path || '');

    if (!ALLOWED_BUCKETS.has(bucket)) {
      return res.status(400).json({ error: 'Invalid bucket.' });
    }
    if (!storagePath.startsWith(`${ctx.businessId}/`)) {
      return res.status(403).json({
        error: 'Forbidden: Storage object does not belong to your business.',
      });
    }

    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin.storage
      .from(bucket)
      .createSignedUrl(storagePath, 3600);

    if (error) {
      return res.status(404).json({ error: error.message });
    }
    return res.json({ signedUrl: data.signedUrl });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Signed URL failed' });
  }
});

apiRouter.delete(
  '/storage/object',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'administrator']),
  async (req, res) => {
    try {
      const ctx = req.authContext!;
      const { bucket, storagePath } = req.body ?? {};
      if (!ALLOWED_BUCKETS.has(bucket) || typeof storagePath !== 'string') {
        return res.status(400).json({ error: 'Invalid bucket or storagePath.' });
      }
      if (!storagePath.startsWith(`${ctx.businessId}/`)) {
        return res.status(403).json({ error: 'Forbidden: Cannot delete another business’s file.' });
      }

      const supabaseAdmin = createSupabaseAdminClient();
      const { error } = await supabaseAdmin.storage.from(bucket).remove([storagePath]);
      if (error) {
        return res.status(502).json({ error: error.message });
      }

      const db = getDb();
      await db
        .delete(productImages)
        .where(
          and(
            eq(productImages.businessId, ctx.businessId!),
            eq(productImages.storagePath, storagePath),
          ),
        );

      return res.json({ deleted: true });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Delete failed' });
    }
  },
);
