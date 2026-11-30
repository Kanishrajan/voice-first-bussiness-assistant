import { Router } from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import crypto from 'node:crypto';
import { getDb, getMissingDatabaseEnvVars, isDatabaseConfigured } from '../../db/index.ts';
import {
  aiGenerations,
  businesses,
  businessMembers,
  businessSettings,
  catalogueItems,
  catalogues,
  catalogueViews,
  conversationMessages,
  conversations,
  costHistory,
  inventory,
  marketingContent,
  notifications,
  pricingRules,
  productCosts,
  productImages,
  productMaterials,
  products,
  profiles,
  saleItems,
  sales,
  stockMovements,
  supplierPriceHistory,
  supplierProducts,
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
import { verifyProfilesTableReady } from '../services/profileService.ts';
import { formatSafeDatabaseLog, toPublicDatabaseErrorMessage } from '../utils/pgError.ts';
import {
  approvePricingSchema,
  assistantTurnSchema,
  businessSchema,
  catalogueSchema,
  costCalculationSchema,
  inventoryPatchSchema,
  inventorySchema,
  marketingGenerateSchema,
  marketingPatchSchema,
  productMaterialSchema,
  productSchema,
  profilePatchSchema,
  saleSchema,
  supplierMaterialAddSchema,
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

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isSafeBusinessStoragePath(businessId: string, storagePath: string): boolean {
  if (!storagePath || storagePath.includes('..') || storagePath.includes('\\') || storagePath.includes('\0')) {
    return false;
  }
  const safePathPattern = new RegExp(`^${businessId}/[a-zA-Z0-9._-]+$`);
  return safePathPattern.test(storagePath);
}

function mapMarketingChannelToDb(channel: string): {
  contentType: string;
  platform: string | null;
} {
  switch (channel) {
    case 'whatsapp':
      return { contentType: 'whatsapp_message', platform: 'whatsapp' };
    case 'instagram':
      return { contentType: 'social_post', platform: 'instagram' };
    case 'social_post':
      return { contentType: 'social_post', platform: 'instagram' };
    case 'ad_short':
      return { contentType: 'advertisement', platform: null };
    case 'description':
      return { contentType: 'product_promotion', platform: 'website' };
    case 'usp':
      return { contentType: 'product_promotion', platform: null };
    default:
      return { contentType: 'general', platform: null };
  }
}

function getPublicMapboxAccessToken(): string {
  const token = (
    process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN ||
    process.env.VITE_MAPBOX_ACCESS_TOKEN ||
    process.env.MAPBOX_ACCESS_TOKEN ||
    ''
  ).trim();
  // Never expose a Mapbox secret key (sk.*) to browser clients
  if (!token || token.startsWith('sk.')) {
    return '';
  }
  return token;
}

// 1. Health & Integration Diagnostics
apiRouter.get('/health', async (_req, res) => {
  const missingSupabase = getMissingServerSupabaseEnvVars();
  const missingDb = getMissingDatabaseEnvVars();
  const missingGemini = getMissingGeminiEnvVars();

  const dbProbe = isDatabaseConfigured()
    ? await verifyProfilesTableReady()
    : {
        ready: false,
        tableExists: false,
        missingColumns: [],
        errorMessage: 'DATABASE_URL is not configured.',
      };

  res.json({
    ok: true,
    integrations: {
      supabaseBrowser: Boolean(getPublicSupabaseUrl() && getPublicSupabasePublishableKey()),
      supabaseServer: isServerSupabaseConfigured(),
      database: isDatabaseConfigured() && dbProbe.ready,
      geminiAi: missingGemini.length === 0,
      mapsProvider: Boolean(getPublicMapboxAccessToken()),
    },
    missingEnvVars: Array.from(new Set([...missingSupabase, ...missingDb, ...missingGemini])),
    databaseDiagnostic: dbProbe.ready
      ? undefined
      : {
          tableExists: dbProbe.tableExists,
          missingColumns: dbProbe.missingColumns,
          errorCode: dbProbe.errorCode,
          errorMessage: dbProbe.errorMessage,
        },
  });
});

// 2. Public Client Config (strictly public URL + publishable key + public app URL + public Mapbox pk.* token)
apiRouter.get('/public-config', (_req, res) => {
  const mapboxAccessToken = getPublicMapboxAccessToken();
  res.json({
    supabaseUrl: getPublicSupabaseUrl(),
    supabasePublishableKey: getPublicSupabasePublishableKey(),
    appUrl:
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.APP_URL ||
      '',
    mapsConfigured: Boolean(mapboxAccessToken),
    mapboxAccessToken,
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
function buildSamplePublicCataloguePayload() {
  return {
    isSampleData: true,
    catalogue: {
      title: 'Madurai Heritage Collection 2026 (Sample)',
      subtitle: 'Hand-cast brass lamps, Sungudi cotton sarees, and Vilachery terracotta',
      slug: 'madurai-handcraft-sample-2026',
      styleVariant: 'brutalist_grid',
      includeContactInfo: true,
      includeBusinessAddress: false,
      showPrices: true,
    },
    business: {
      name: DEMO_BUSINESS.name,
      category: DEMO_BUSINESS.category,
      city: DEMO_BUSINESS.city,
      state: DEMO_BUSINESS.state,
      phone: DEMO_BUSINESS.phone,
      email: DEMO_BUSINESS.email,
      address: null,
    },
    products: DEMO_PRODUCTS,
  };
}

apiRouter.get('/public/catalogues/:slug', async (req, res) => {
  if (!isDatabaseConfigured()) {
    if (req.params.slug === 'madurai-handcraft-sample-2026') {
      return res.json(buildSamplePublicCataloguePayload());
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
      if (req.params.slug === 'madurai-handcraft-sample-2026') {
        return res.json(buildSamplePublicCataloguePayload());
      }
      return res.status(404).json({ error: 'Catalogue not found or is set to private.' });
    }

    const biz = await getBusinessById(cat.businessId);
    if (!biz) {
      return res.status(404).json({ error: 'Business not found.' });
    }

    const links = await db
      .select()
      .from(catalogueItems)
      .where(and(eq(catalogueItems.catalogueId, cat.id), eq(catalogueItems.isVisible, true)));

    const allBizProducts = await getBusinessProducts(cat.businessId);
    const linkedProducts = links
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((l) => allBizProducts.find((p) => p.id === l.productId))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    await db.transaction(async (tx) => {
      await tx
        .update(catalogues)
        .set({ viewCount: cat.viewCount + 1, updatedAt: new Date() })
        .where(eq(catalogues.id, cat.id));

      await tx.insert(catalogueViews).values({
        catalogueId: cat.id,
        source: typeof req.query.source === 'string' ? req.query.source : 'direct_link',
        referrerUrl: req.get('referer')?.slice(0, 500) ?? null,
        pagesViewed: 1,
      });
    });

    const theme = (cat.themeSettings ?? {}) as Record<string, unknown>;
    const includeBusinessAddress = Boolean(theme.includeBusinessAddress);

    return res.json({
      isSampleData: false,
      catalogue: {
        id: cat.id,
        title: cat.title,
        subtitle: cat.description,
        slug: cat.slug,
        styleVariant: (theme.styleVariant as string) || 'brutalist_grid',
        includeContactInfo: cat.showBusinessContact,
        includeBusinessAddress,
        showPrices: cat.showPrices,
      },
      business: {
        name: biz.name,
        category: biz.category,
        city: biz.city,
        state: biz.state,
        phone: cat.showBusinessContact ? biz.phone : null,
        email: cat.showBusinessContact ? biz.email : null,
        address: includeBusinessAddress && biz.locationConsent ? biz.address : null,
      },
      products: linkedProducts.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        description: p.description,
        materialsSummary: p.materialsSummary,
        sellingPrice: cat.showPrices ? p.sellingPrice : 0,
        imageUrl: p.imageUrl,
        images: p.images,
      })),
    });
  } catch (err) {
    formatSafeDatabaseLog('GET /api/public/catalogues/:slug', err);
    return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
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
        phone: profile?.phone || '',
        preferredLanguage: profile?.preferredLanguage || 'ta-en',
        onboardingCompleted: profile?.onboardingCompleted ?? false,
        voiceConsentGiven: profile?.voiceConsentGiven ?? false,
      },
      businesses: memberships,
      activeBusiness,
      role: ctx.role,
    });
  } catch (err) {
    formatSafeDatabaseLog('GET /api/me', err);
    return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
  }
});

apiRouter.patch('/me/profile', requireAuth, async (req, res) => {
  const parsed = profilePatchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile update' });
  }
  try {
    const ctx = req.authContext!;
    const db = getDb();
    const d = parsed.data;

    const updatePayload: Record<string, unknown> = { updatedAt: new Date() };
    if (d.fullName !== undefined) updatePayload.fullName = d.fullName;
    if (d.phone !== undefined) updatePayload.phone = d.phone;
    if (d.preferredLanguage !== undefined) updatePayload.preferredLanguage = d.preferredLanguage;
    if (d.onboardingCompleted !== undefined) updatePayload.onboardingCompleted = d.onboardingCompleted;
    if (d.voiceConsentGiven !== undefined) {
      updatePayload.voiceConsentGiven = d.voiceConsentGiven;
      if (d.voiceConsentGiven) updatePayload.voiceConsentAt = new Date();
    }

    const [updated] = await db
      .update(profiles)
      .set(updatePayload)
      .where(eq(profiles.id, ctx.userId))
      .returning();

    return res.json({ profile: updated });
  } catch (err) {
    formatSafeDatabaseLog('PATCH /api/me/profile', err);
    return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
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

    const createdId = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(businesses)
        .values({
          ownerId: ctx.userId,
          businessName: data.name,
          businessType: data.businessType,
          description: data.description ?? null,
          city: data.city ?? null,
          state: data.state ?? 'Tamil Nadu',
          postalCode: data.postalCode ?? null,
          addressLine: data.locationConsent ? (data.address ?? null) : null,
          phone: data.phone ?? null,
          email: data.email || null,
          website: data.website || null,
          country: 'India',
        })
        .returning();

      await tx.insert(businessSettings).values({
        businessId: created.id,
        preferredLanguage: data.preferredLanguage,
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        gstRegistered: data.gstRegistered ?? false,
        gstNumber: data.gstNumber ?? null,
        notificationPreferences: {
          workspaceMeta: {
            category: data.category,
            locationConsent: data.locationConsent,
            latitude: data.locationConsent && data.latitude != null ? data.latitude : null,
            longitude: data.locationConsent && data.longitude != null ? data.longitude : null,
          },
        },
      });

      await tx.insert(businessMembers).values({
        businessId: created.id,
        userId: ctx.userId,
        role: 'owner',
        invitationStatus: 'active',
      });

      await tx
        .update(profiles)
        .set({
          onboardingCompleted: true,
          preferredLanguage: data.preferredLanguage,
          updatedAt: new Date(),
        })
        .where(eq(profiles.id, ctx.userId));

      return created.id;
    });

    await logAudit({
      businessId: createdId,
      userId: ctx.userId,
      action: 'create',
      entityType: 'business',
      entityId: createdId,
      description: 'Created business workspace during onboarding',
      ipAddress: req.ip,
    });

    const hydrated = await getBusinessById(createdId);
    return res.status(201).json({ business: hydrated });
  } catch (err) {
    formatSafeDatabaseLog('POST /api/businesses', err);
    return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
  }
});

apiRouter.patch(
  '/business',
  requireAuth,
  requireBusinessRole(['owner', 'manager']),
  async (req, res) => {
    const parsed = businessSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const data = parsed.data;

      await db.transaction(async (tx) => {
        await tx
          .update(businesses)
          .set({
            businessName: data.name,
            businessType: data.businessType,
            description: data.description ?? null,
            city: data.city ?? null,
            state: data.state ?? 'Tamil Nadu',
            postalCode: data.postalCode ?? null,
            addressLine: data.locationConsent ? (data.address ?? null) : null,
            phone: data.phone ?? null,
            email: data.email || null,
            website: data.website || null,
            updatedAt: new Date(),
          })
          .where(eq(businesses.id, ctx.businessId!));

        const [existingSettings] = await tx
          .select()
          .from(businessSettings)
          .where(eq(businessSettings.businessId, ctx.businessId!))
          .limit(1);

        const nextPrefs = {
          ...((existingSettings?.notificationPreferences ?? {}) as Record<string, unknown>),
          workspaceMeta: {
            category: data.category,
            locationConsent: data.locationConsent,
            latitude: data.locationConsent && data.latitude != null ? data.latitude : null,
            longitude: data.locationConsent && data.longitude != null ? data.longitude : null,
          },
        };

        if (existingSettings) {
          await tx
            .update(businessSettings)
            .set({
              preferredLanguage: data.preferredLanguage,
              gstRegistered: data.gstRegistered ?? false,
              gstNumber: data.gstNumber ?? null,
              notificationPreferences: nextPrefs,
              updatedAt: new Date(),
            })
            .where(eq(businessSettings.businessId, ctx.businessId!));
        } else {
          await tx.insert(businessSettings).values({
            businessId: ctx.businessId!,
            preferredLanguage: data.preferredLanguage,
            currency: 'INR',
            timezone: 'Asia/Kolkata',
            gstRegistered: data.gstRegistered ?? false,
            gstNumber: data.gstNumber ?? null,
            notificationPreferences: nextPrefs,
          });
        }
      });

      await logAudit({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action: 'update',
        entityType: 'business',
        entityId: ctx.businessId,
        description: 'Updated business profile & settings',
        ipAddress: req.ip,
      });

      const updated = await getBusinessById(ctx.businessId!);
      return res.json({ business: updated });
    } catch (err) {
      formatSafeDatabaseLog('PATCH /api/business', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

// 6. Full Authenticated Workspace Read (strictly scoped to req.authContext.businessId)
apiRouter.get(
  '/workspace',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'employee', 'staff']),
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
        isSampleData: false,
        business,
        role: req.authContext!.role,
        products: productsList,
        suppliers: supplierBundle.suppliers,
        priceHistory: supplierBundle.priceHistory,
        inventory: inventoryList,
        costRecords: costPricingBundle.costRecords,
        recommendations: costPricingBundle.recommendations,
        sales: salesBundle.sales,
        expenses: salesBundle.expenses,
        notifications: salesBundle.notifications,
        conversations: conversationBundle.conversations,
        voiceTranscripts: conversationBundle.transcripts,
        marketing: marketingList,
        catalogues: cataloguesList,
      });
    } catch (err) {
      formatSafeDatabaseLog('GET /api/workspace', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

// 7. Products CRUD (Business-Isolated, Transactional)
apiRouter.post(
  '/products',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'employee', 'staff']),
  async (req, res) => {
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product data' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const d = parsed.data;

      const created = await db.transaction(async (tx) => {
        const [prod] = await tx
          .insert(products)
          .values({
            businessId: ctx.businessId!,
            name: d.name,
            sku: d.sku?.trim() || null,
            category: d.category,
            unit: d.unit || 'piece',
            description: d.description ?? null,
            sellingPrice: String(d.sellingPrice),
            status: d.status,
          })
          .returning();

        // Store unit cost in product_costs
        await tx.insert(productCosts).values({
          productId: prod.id,
          materialCost: String(d.unitCost),
          productionQuantity: '1',
          notes: d.productionMethod || d.craftsmanshipNotes || null,
        });

        // Create corresponding inventory record
        await tx.insert(inventory).values({
          productId: prod.id,
          quantityAvailable: String(d.stockQuantity),
          quantityReserved: '0',
          minimumStockLevel: String(d.minimumStockLevel ?? 5),
          unit: d.unit || 'piece',
          lastRestockedAt: d.stockQuantity > 0 ? new Date() : null,
        });

        if (d.stockQuantity > 0) {
          await tx.insert(stockMovements).values({
            productId: prod.id,
            movementType: 'production',
            quantity: String(d.stockQuantity),
            direction: 'in',
            unitCost: String(d.unitCost),
            notes: 'Initial stock on product creation',
            performedBy: ctx.userId,
          });
        }

        if (d.materialsSummary?.trim()) {
          let supplierName: string | null = null;
          if (d.primarySupplierId) {
            const [sup] = await tx
              .select({ supplierName: suppliers.supplierName })
              .from(suppliers)
              .where(
                and(
                  eq(suppliers.id, d.primarySupplierId),
                  eq(suppliers.businessId, ctx.businessId!),
                ),
              )
              .limit(1);
            supplierName = sup?.supplierName ?? null;
          }
          await tx.insert(productMaterials).values({
            productId: prod.id,
            materialName: d.materialsSummary.trim().slice(0, 120),
            quantity: '1',
            unit: 'batch',
            costPerUnit: String(d.unitCost),
            supplierName,
          });
        }

        if (d.stockQuantity <= (d.minimumStockLevel ?? 5)) {
          await tx.insert(notifications).values({
            businessId: ctx.businessId!,
            title: `Low stock: ${prod.name}`,
            message: `Stock (${d.stockQuantity} ${d.unit}) is at or below minimum threshold (${d.minimumStockLevel ?? 5}).`,
            notificationType: d.stockQuantity === 0 ? 'out_of_stock' : 'low_stock',
            referenceType: 'product',
            referenceId: prod.id,
            actionUrl: '/inventory',
          });
        }

        return prod;
      });

      await logAudit({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action: 'create',
        entityType: 'product',
        entityId: created.id,
        description: `Created product ${created.name}`,
        ipAddress: req.ip,
      });

      return res.status(201).json({
        product: {
          ...created,
          unitCost: d.unitCost,
          sellingPrice: Number(created.sellingPrice),
          stockQuantity: d.stockQuantity,
          images: [],
        },
      });
    } catch (err) {
      formatSafeDatabaseLog('POST /api/products', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

apiRouter.patch(
  '/products/:id',
  requireAuth,
  requireBusinessRole(['owner', 'manager']),
  async (req, res) => {
    if (!UUID_REGEX.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid product ID.' });
    }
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

      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(products)
          .set({
            ...(d.name !== undefined ? { name: d.name } : {}),
            ...(d.sku !== undefined ? { sku: d.sku?.trim() || null } : {}),
            ...(d.category !== undefined ? { category: d.category } : {}),
            ...(d.unit !== undefined ? { unit: d.unit } : {}),
            ...(d.description !== undefined ? { description: d.description } : {}),
            ...(d.sellingPrice !== undefined ? { sellingPrice: String(d.sellingPrice) } : {}),
            ...(d.status !== undefined ? { status: d.status } : {}),
            updatedAt: new Date(),
          })
          .where(and(eq(products.id, req.params.id), eq(products.businessId, ctx.businessId!)))
          .returning();

        if (d.unitCost !== undefined) {
          const [latestCost] = await tx
            .select()
            .from(productCosts)
            .where(eq(productCosts.productId, existing.id))
            .orderBy(desc(productCosts.calculatedAt))
            .limit(1);

          const prevUnitCost = latestCost ? Number(latestCost.costPerUnit ?? 0) : null;
          const [newCostRow] = await tx
            .insert(productCosts)
            .values({
              productId: existing.id,
              materialCost: String(d.unitCost),
              productionQuantity: '1',
              notes: d.productionMethod ?? latestCost?.notes ?? 'Updated via product editor',
            })
            .returning();

          if (prevUnitCost !== null && prevUnitCost !== d.unitCost) {
            const pct =
              prevUnitCost > 0
                ? Number((((d.unitCost - prevUnitCost) / prevUnitCost) * 100).toFixed(2))
                : 0;
            await tx.insert(costHistory).values({
              productId: existing.id,
              productCostId: newCostRow.id,
              previousCost: String(prevUnitCost),
              newCost: String(d.unitCost),
              changePercentage: String(pct),
              changeReason: 'Product unit cost updated',
              recordedBy: ctx.userId,
            });
          }
        }

        if (d.stockQuantity !== undefined || d.minimumStockLevel !== undefined) {
          const [inv] = await tx
            .select()
            .from(inventory)
            .where(eq(inventory.productId, existing.id))
            .limit(1);

          if (inv) {
            await tx
              .update(inventory)
              .set({
                ...(d.stockQuantity !== undefined
                  ? { quantityAvailable: String(d.stockQuantity) }
                  : {}),
                ...(d.minimumStockLevel !== undefined
                  ? { minimumStockLevel: String(d.minimumStockLevel) }
                  : {}),
                lastUpdatedAt: new Date(),
                updatedAt: new Date(),
              })
              .where(eq(inventory.id, inv.id));
          } else {
            await tx.insert(inventory).values({
              productId: existing.id,
              quantityAvailable: String(d.stockQuantity ?? 0),
              minimumStockLevel: String(d.minimumStockLevel ?? 5),
              unit: d.unit ?? existing.unit,
            });
          }
        }

        return row;
      });

      await logAudit({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action: 'update',
        entityType: 'product',
        entityId: updated.id,
        description: `Updated product ${updated.name}`,
        ipAddress: req.ip,
      });

      return res.json({
        product: {
          ...updated,
          unitCost: d.unitCost ?? 0,
          sellingPrice: Number(updated.sellingPrice),
        },
      });
    } catch (err) {
      const status = (err as Error & { statusCode?: number }).statusCode || 500;
      formatSafeDatabaseLog('PATCH /api/products/:id', err);
      return res.status(status).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

apiRouter.delete(
  '/products/:id',
  requireAuth,
  requireBusinessRole(['owner', 'manager']),
  async (req, res) => {
    if (!UUID_REGEX.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid product ID.' });
    }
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
        action: 'delete',
        entityType: 'product',
        entityId: req.params.id,
        description: `Deleted product ${existing.name}`,
        ipAddress: req.ip,
      });

      return res.json({ deleted: true, id: req.params.id });
    } catch (err) {
      formatSafeDatabaseLog('DELETE /api/products/:id', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

// Product Bill of Materials
apiRouter.post(
  '/products/:id/materials',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'employee', 'staff']),
  async (req, res) => {
    if (!UUID_REGEX.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid product ID.' });
    }
    const parsed = productMaterialSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid material data' });
    }
    try {
      const ctx = req.authContext!;
      const existing = await getSingleProduct(ctx.businessId!, req.params.id);
      if (!existing) {
        return res.status(404).json({ error: 'Product not found in your business workspace.' });
      }
      const db = getDb();
      const d = parsed.data;
      const [created] = await db
        .insert(productMaterials)
        .values({
          productId: existing.id,
          materialName: d.materialName,
          materialCategory: d.materialCategory ?? null,
          quantity: String(d.quantity),
          unit: d.unit,
          costPerUnit: String(d.costPerUnit),
          supplierName: d.supplierName ?? null,
          notes: d.notes ?? null,
        })
        .returning();

      return res.status(201).json({ material: created });
    } catch (err) {
      formatSafeDatabaseLog('POST /api/products/:id/materials', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

// 8. Suppliers & Price Change Ripple Engine
apiRouter.post(
  '/suppliers',
  requireAuth,
  requireBusinessRole(['owner', 'manager']),
  async (req, res) => {
    const parsed = supplierSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid supplier data' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const d = parsed.data;

      const sup = await db.transaction(async (tx) => {
        const [createdSup] = await tx
          .insert(suppliers)
          .values({
            businessId: ctx.businessId!,
            supplierName: d.name,
            contactPerson: d.contactName ?? null,
            phone: d.phone,
            email: d.email || null,
            supplierCategory: d.supplierCategory ?? null,
            gstNumber: d.gstNumber ?? null,
            city: d.city ?? null,
            state: d.state ?? null,
            addressLine: d.address ?? null,
            paymentTerms: d.paymentTerms ?? null,
            notes: d.notes ?? null,
            country: 'India',
            status: 'active',
          })
          .returning();

        if (d.initialMaterial) {
          const [sp] = await tx
            .insert(supplierProducts)
            .values({
              supplierId: createdSup.id,
              materialName: d.initialMaterial.materialName,
              unit: d.initialMaterial.unit,
              unitPrice: String(d.initialMaterial.currentPrice),
              minimumOrderQuantity: '1',
              isAvailable: true,
            })
            .returning();

          await tx.insert(supplierPriceHistory).values({
            supplierProductId: sp.id,
            previousPrice: String(d.initialMaterial.currentPrice),
            newPrice: String(d.initialMaterial.currentPrice),
            changeReason: 'Initial supplier rate recorded',
            recordedBy: ctx.userId,
          });
        }

        return createdSup;
      });

      await logAudit({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action: 'create',
        entityType: 'supplier',
        entityId: sup.id,
        description: `Added supplier ${sup.supplierName}`,
        ipAddress: req.ip,
      });

      return res.status(201).json({ supplier: sup });
    } catch (err) {
      formatSafeDatabaseLog('POST /api/suppliers', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

apiRouter.post(
  '/suppliers/materials',
  requireAuth,
  requireBusinessRole(['owner', 'manager']),
  async (req, res) => {
    const parsed = supplierMaterialAddSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid material data' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const d = parsed.data;
      const [sup] = await db
        .select()
        .from(suppliers)
        .where(and(eq(suppliers.id, d.supplierId), eq(suppliers.businessId, ctx.businessId!)))
        .limit(1);

      if (!sup) {
        return res.status(404).json({ error: 'Supplier not found in your business workspace.' });
      }

      const sp = await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(supplierProducts)
          .values({
            supplierId: sup.id,
            materialName: d.materialName,
            materialCategory: d.materialCategory ?? null,
            unit: d.unit,
            unitPrice: String(d.unitPrice),
            minimumOrderQuantity: String(d.minimumOrderQuantity),
            isAvailable: true,
          })
          .returning();

        await tx.insert(supplierPriceHistory).values({
          supplierProductId: created.id,
          previousPrice: String(d.unitPrice),
          newPrice: String(d.unitPrice),
          changeReason: 'Material added to supplier',
          recordedBy: ctx.userId,
        });

        return created;
      });

      return res.status(201).json({ material: sp });
    } catch (err) {
      formatSafeDatabaseLog('POST /api/suppliers/materials', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

apiRouter.delete(
  '/suppliers/:id',
  requireAuth,
  requireBusinessRole(['owner', 'manager']),
  async (req, res) => {
    if (!UUID_REGEX.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid supplier ID.' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const [deleted] = await db
        .delete(suppliers)
        .where(and(eq(suppliers.id, req.params.id), eq(suppliers.businessId, ctx.businessId!)))
        .returning();
      if (!deleted) {
        return res.status(404).json({ error: 'Supplier not found in your business workspace.' });
      }
      await logAudit({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action: 'delete',
        entityType: 'supplier',
        entityId: deleted.id,
        description: `Deleted supplier ${deleted.supplierName}`,
        ipAddress: req.ip,
      });
      return res.json({ deleted: true });
    } catch (err) {
      formatSafeDatabaseLog('DELETE /api/suppliers/:id', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

apiRouter.post(
  '/suppliers/price-update',
  requireAuth,
  requireBusinessRole(['owner', 'manager']),
  async (req, res) => {
    const parsed = supplierPriceUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid price update' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const d = parsed.data;

      // Join supplier_products -> suppliers to strictly verify business ownership
      const [found] = await db
        .select({
          sp: supplierProducts,
          sup: suppliers,
        })
        .from(supplierProducts)
        .innerJoin(suppliers, eq(supplierProducts.supplierId, suppliers.id))
        .where(
          and(
            eq(supplierProducts.id, d.supplierMaterialId),
            eq(suppliers.businessId, ctx.businessId!),
          ),
        )
        .limit(1);

      if (!found) {
        return res.status(404).json({ error: 'Supplier material not found in your business.' });
      }

      const supMat = found.sp;
      const oldPrice = Number(supMat.unitPrice);
      const newPrice = d.newPrice;
      const pctChange =
        oldPrice > 0 ? Number((((newPrice - oldPrice) / oldPrice) * 100).toFixed(2)) : 0;

      const generatedRecs = await db.transaction(async (tx) => {
        await tx
          .update(supplierProducts)
          .set({
            unitPrice: String(newPrice),
            lastPriceUpdatedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(supplierProducts.id, supMat.id));

        await tx.insert(supplierPriceHistory).values({
          supplierProductId: supMat.id,
          previousPrice: String(oldPrice),
          newPrice: String(newPrice),
          changeReason: d.reason || 'Supplier rate revision',
          recordedBy: ctx.userId,
        });

        // Identify affected products belonging to this business (matching supplier name or material name in product_materials)
        const bizProducts = await tx
          .select()
          .from(products)
          .where(eq(products.businessId, ctx.businessId!));

        const bizProductIds = bizProducts.map((p) => p.id);
        const prodMats =
          bizProductIds.length > 0
            ? await tx
                .select()
                .from(productMaterials)
                .where(inArray(productMaterials.productId, bizProductIds))
            : [];

        const matchedProductIds = new Set(
          prodMats
            .filter(
              (m) =>
                m.supplierName?.toLowerCase() === found.sup.supplierName.toLowerCase() ||
                m.materialName.toLowerCase().includes(supMat.materialName.toLowerCase()),
            )
            .map((m) => m.productId),
        );

        const affectedProducts = bizProducts.filter((p) => matchedProductIds.has(p.id));
        const results = [];

        for (const prod of affectedProducts) {
          const [latestCost] = await tx
            .select()
            .from(productCosts)
            .where(eq(productCosts.productId, prod.id))
            .orderBy(desc(productCosts.calculatedAt))
            .limit(1);

          const currentUnitCost = latestCost ? Number(latestCost.costPerUnit ?? 0) : 0;
          const currentSelling = Number(prod.sellingPrice);

          const impact = calculateSupplierPriceImpact({
            oldMaterialPrice: oldPrice,
            newMaterialPrice: newPrice,
            materialQuantityPerBatch: 1,
            otherBatchCosts: Math.max(0, currentUnitCost - oldPrice),
            batchQuantity: 1,
            currentSellingPrice: currentSelling,
          });

          const [newCost] = await tx
            .insert(productCosts)
            .values({
              productId: prod.id,
              materialCost: String(impact.newUnitCost),
              productionQuantity: '1',
              notes: `Recalculated after ${supMat.materialName} rate change`,
            })
            .returning();

          await tx.insert(costHistory).values({
            productId: prod.id,
            productCostId: newCost.id,
            previousCost: String(currentUnitCost),
            newCost: String(impact.newUnitCost),
            changePercentage: String(pctChange),
            changeReason: `${supMat.materialName} price revision`,
            recordedBy: ctx.userId,
          });

          const triggerReason = `${supMat.materialName} changed ${pctChange >= 0 ? '+' : ''}${pctChange}% (₹${oldPrice} -> ₹${newPrice})`;
          const expectedProfit = Number(
            (impact.suggestedNewSellingPrice - impact.newUnitCost).toFixed(2),
          );

          const [rec] = await tx
            .insert(aiGenerations)
            .values({
              businessId: ctx.businessId!,
              userId: ctx.userId,
              generationType: 'pricing_suggestion',
              inputPrompt: triggerReason,
              generatedContent: `Suggested selling price ₹${impact.suggestedNewSellingPrice} for ${prod.name}`,
              aiProvider: 'voicefirst-engine',
              aiModel: 'margin-calculator-v1',
              generationStatus: 'completed',
              generatedData: {
                productId: prod.id,
                productName: prod.name,
                costRecordId: newCost.id,
                method: 'target_margin',
                targetMarginPercent: 35,
                unitCost: impact.newUnitCost,
                suggestedSellingPrice: impact.suggestedNewSellingPrice,
                expectedProfitPerUnit: expectedProfit,
                effectiveMarginPercent: 35,
                triggerReason,
                approvalStatus: 'pending_approval',
              },
            })
            .returning();

          results.push({ rec, impact, productName: prod.name });
        }

        if (results.length > 0) {
          await tx.insert(notifications).values({
            businessId: ctx.businessId!,
            title: `Material price update affects ${results.length} product(s)`,
            message: `${supMat.materialName} updated to ₹${newPrice}. Review suggested prices before publishing.`,
            notificationType: 'supplier_price_change',
            priority: 'high',
            referenceType: 'supplier_product',
            referenceId: supMat.id,
            actionUrl: '/pricing-engine',
          });
        }

        return results;
      });

      return res.json({
        oldPrice,
        newPrice,
        percentageChange: pctChange,
        affectedRecommendations: generatedRecs,
      });
    } catch (err) {
      formatSafeDatabaseLog('POST /api/suppliers/price-update', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

// 9. Inventory Management (linked 1-to-1 with products)
apiRouter.post(
  '/inventory',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'employee', 'staff']),
  async (req, res) => {
    const parsed = inventorySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid inventory item' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const d = parsed.data;

      if (!d.productId && !d.materialName) {
        return res.status(400).json({ error: 'Select a product or provide an item name.' });
      }

      const item = await db.transaction(async (tx) => {
        let targetProductId = d.productId;
        if (targetProductId) {
          const [ownedProd] = await tx
            .select()
            .from(products)
            .where(and(eq(products.id, targetProductId), eq(products.businessId, ctx.businessId!)))
            .limit(1);
          if (!ownedProd) {
            throw new Error('Product not found in your business workspace.');
          }
        } else {
          // Create a material/stock product record so inventory FK is satisfied cleanly
          const [createdProd] = await tx
            .insert(products)
            .values({
              businessId: ctx.businessId!,
              name: d.materialName!,
              category: 'Raw Material',
              unit: d.unit,
              sellingPrice: String(d.purchasePrice),
              status: 'active',
            })
            .returning();
          targetProductId = createdProd.id;
          await tx.insert(productCosts).values({
            productId: targetProductId,
            materialCost: String(d.purchasePrice),
            productionQuantity: '1',
          });
        }

        const [existingInv] = await tx
          .select()
          .from(inventory)
          .where(eq(inventory.productId, targetProductId))
          .limit(1);

        let savedInv;
        if (existingInv) {
          [savedInv] = await tx
            .update(inventory)
            .set({
              quantityAvailable: String(d.quantityAvailable),
              minimumStockLevel: String(d.minimumStockLevel),
              unit: d.unit,
              lastUpdatedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(inventory.id, existingInv.id))
            .returning();
        } else {
          [savedInv] = await tx
            .insert(inventory)
            .values({
              productId: targetProductId,
              quantityAvailable: String(d.quantityAvailable),
              quantityReserved: '0',
              minimumStockLevel: String(d.minimumStockLevel),
              unit: d.unit,
              lastRestockedAt: d.quantityAvailable > 0 ? new Date() : null,
            })
            .returning();
        }

        if (d.quantityAvailable > 0) {
          await tx.insert(stockMovements).values({
            productId: targetProductId,
            movementType: 'purchase',
            quantity: String(d.quantityAvailable),
            direction: 'in',
            unitCost: String(d.purchasePrice),
            notes: d.notes ?? 'Inventory stock recorded',
            performedBy: ctx.userId,
          });
        }

        if (d.quantityAvailable <= d.minimumStockLevel) {
          await tx.insert(notifications).values({
            businessId: ctx.businessId!,
            title: `Low stock: ${d.materialName || 'Inventory item'}`,
            message: `Available ${d.quantityAvailable} ${d.unit} is at or below minimum ${d.minimumStockLevel} ${d.unit}.`,
            notificationType: d.quantityAvailable === 0 ? 'out_of_stock' : 'low_stock',
            referenceType: 'inventory',
            referenceId: savedInv.id,
            actionUrl: '/inventory',
          });
        }

        return savedInv;
      });

      return res.status(201).json({ item });
    } catch (err) {
      formatSafeDatabaseLog('POST /api/inventory', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

apiRouter.patch(
  '/inventory/:id',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'employee', 'staff']),
  async (req, res) => {
    if (!UUID_REGEX.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid inventory ID.' });
    }
    const parsed = inventoryPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid stock update' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const d = parsed.data;

      const [found] = await db
        .select({ inv: inventory, prod: products })
        .from(inventory)
        .innerJoin(products, eq(inventory.productId, products.id))
        .where(and(eq(inventory.id, req.params.id), eq(products.businessId, ctx.businessId!)))
        .limit(1);

      if (!found) {
        return res.status(404).json({ error: 'Inventory record not found in your business.' });
      }

      const prevQty = Number(found.inv.quantityAvailable);
      const reservedQty = Number(found.inv.quantityReserved);
      if (d.quantityAvailable < reservedQty) {
        return res.status(400).json({
          error: `Available stock cannot be less than reserved quantity (${reservedQty}).`,
        });
      }

      const delta = Number((d.quantityAvailable - prevQty).toFixed(3));
      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(inventory)
          .set({
            quantityAvailable: String(d.quantityAvailable),
            ...(d.minimumStockLevel !== undefined
              ? { minimumStockLevel: String(d.minimumStockLevel) }
              : {}),
            lastRestockedAt: delta > 0 ? new Date() : found.inv.lastRestockedAt,
            lastUpdatedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(inventory.id, found.inv.id))
          .returning();

        if (delta !== 0) {
          await tx.insert(stockMovements).values({
            productId: found.prod.id,
            movementType: d.movementType,
            quantity: String(Math.abs(delta)),
            direction: delta > 0 ? 'in' : 'out',
            notes: d.notes ?? 'Manual stock adjustment',
            performedBy: ctx.userId,
          });
        }

        const minLvl = d.minimumStockLevel ?? Number(found.inv.minimumStockLevel);
        if (d.quantityAvailable <= minLvl) {
          await tx.insert(notifications).values({
            businessId: ctx.businessId!,
            title: `Low stock: ${found.prod.name}`,
            message: `Stock (${d.quantityAvailable} ${found.inv.unit}) is at or below minimum ${minLvl} ${found.inv.unit}.`,
            notificationType: d.quantityAvailable === 0 ? 'out_of_stock' : 'low_stock',
            referenceType: 'inventory',
            referenceId: found.inv.id,
            actionUrl: '/inventory',
          });
        }

        return row;
      });

      return res.json({ item: updated });
    } catch (err) {
      formatSafeDatabaseLog('PATCH /api/inventory/:id', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

// 10. Cost Calculation & Pricing Recommendations (Approval-gated)
apiRouter.post(
  '/pricing/calculate',
  requireAuth,
  requireBusinessRole(['owner', 'manager']),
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

      const cost = calculateCostBreakdown({
        rawMaterialCost: d.rawMaterialCost,
        labourCost: d.labourCost,
        packagingCost: d.packagingCost,
        transportationCost: d.transportationCost,
        otherExpenses: (d.otherExpenses ?? 0) + (d.electricityCost ?? 0),
        batchQuantity: d.batchQuantity,
      });
      const pricing = calculatePricingRecommendation({
        unitCost: cost.unitCost,
        batchQuantity: d.batchQuantity,
        method: d.method,
        markupPercent: d.markupPercent,
        targetMarginPercent: d.targetMarginPercent,
      });

      const db = getDb();
      const { savedRec } = await db.transaction(async (tx) => {
        const [latestCost] = await tx
          .select()
          .from(productCosts)
          .where(eq(productCosts.productId, prod.id))
          .orderBy(desc(productCosts.calculatedAt))
          .limit(1);

        const [savedCost] = await tx
          .insert(productCosts)
          .values({
            productId: prod.id,
            materialCost: String(d.rawMaterialCost),
            labourCost: String(d.labourCost),
            electricityCost: String(d.electricityCost ?? 0),
            packagingCost: String(d.packagingCost),
            transportationCost: String(d.transportationCost),
            otherCost: String(d.otherExpenses),
            productionQuantity: String(cost.batchQuantity),
            notes: d.notes ?? null,
          })
          .returning();

        const prevUnitCost = latestCost ? Number(latestCost.costPerUnit ?? 0) : null;
        if (prevUnitCost !== null && prevUnitCost !== cost.unitCost) {
          const pct =
            prevUnitCost > 0
              ? Number((((cost.unitCost - prevUnitCost) / prevUnitCost) * 100).toFixed(2))
              : 0;
          await tx.insert(costHistory).values({
            productId: prod.id,
            productCostId: savedCost.id,
            previousCost: String(prevUnitCost),
            newCost: String(cost.unitCost),
            changePercentage: String(pct),
            changeReason: 'Batch cost & margin calculation',
            recordedBy: ctx.userId,
          });
        }

        // Save pricing rule
        await tx.insert(pricingRules).values({
          businessId: ctx.businessId!,
          productId: prod.id,
          ruleName: `${prod.name} (${d.method})`,
          pricingMethod: d.method === 'target_margin' ? 'profit_margin' : 'markup',
          targetProfitMargin: d.targetMarginPercent != null ? String(d.targetMarginPercent) : null,
          markupPercentage: d.markupPercent != null ? String(d.markupPercent) : null,
          isActive: true,
        });

        // Persist pending pricing recommendation in ai_generations
        const [rec] = await tx
          .insert(aiGenerations)
          .values({
            businessId: ctx.businessId!,
            userId: ctx.userId,
            generationType: 'pricing_suggestion',
            inputPrompt: 'Manual cost & margin calculation (awaiting approval)',
            generatedContent: `Suggested selling price ₹${pricing.suggestedSellingPrice} for ${prod.name}`,
            aiProvider: 'voicefirst-engine',
            aiModel: 'margin-calculator-v1',
            generationStatus: 'completed',
            generatedData: {
              productId: prod.id,
              productName: prod.name,
              costRecordId: savedCost.id,
              method: d.method,
              markupPercent: d.markupPercent ?? null,
              targetMarginPercent: d.targetMarginPercent ?? null,
              unitCost: cost.unitCost,
              suggestedSellingPrice: pricing.suggestedSellingPrice,
              expectedProfitPerUnit: pricing.expectedProfitPerUnit,
              effectiveMarginPercent: pricing.effectiveMarginPercent,
              triggerReason: 'Manual cost & margin calculation (awaiting approval)',
              approvalStatus: 'pending_approval',
            },
          })
          .returning();

        return { savedCost, savedRec: rec };
      });

      return res.status(201).json({
        costBreakdown: cost,
        pricing,
        recommendationId: savedRec.id,
      });
    } catch (err) {
      formatSafeDatabaseLog('POST /api/pricing/calculate', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

apiRouter.post(
  '/pricing/approve',
  requireAuth,
  requireBusinessRole(['owner', 'manager']),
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
        .from(aiGenerations)
        .where(
          and(
            eq(aiGenerations.id, parsed.data.recommendationId),
            eq(aiGenerations.businessId, ctx.businessId!),
            eq(aiGenerations.generationType, 'pricing_suggestion'),
          ),
        )
        .limit(1);

      if (!rec) {
        return res.status(404).json({ error: 'Recommendation not found in your business workspace.' });
      }

      const data = (rec.generatedData ?? {}) as Record<string, unknown>;
      const productId = typeof data.productId === 'string' ? data.productId : '';
      if (!UUID_REGEX.test(productId)) {
        return res.status(400).json({ error: 'Recommendation does not reference a valid product.' });
      }

      const updatedProduct = await db.transaction(async (tx) => {
        await tx
          .update(aiGenerations)
          .set({
            generatedData: {
              ...data,
              approvalStatus: 'approved',
              approvedSellingPrice: parsed.data.approvedSellingPrice,
              approvedBy: ctx.userId,
              approvedAt: new Date().toISOString(),
            },
            userFeedback: 'helpful',
            updatedAt: new Date(),
          })
          .where(and(eq(aiGenerations.id, rec.id), eq(aiGenerations.businessId, ctx.businessId!)));

        const [prod] = await tx
          .update(products)
          .set({
            sellingPrice: String(parsed.data.approvedSellingPrice),
            status: 'active',
            updatedAt: new Date(),
          })
          .where(and(eq(products.id, productId), eq(products.businessId, ctx.businessId!)))
          .returning();

        return prod;
      });

      await logAudit({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action: 'update',
        entityType: 'product',
        entityId: productId,
        description: `Approved new selling price ₹${parsed.data.approvedSellingPrice}`,
        metadata: { approvedSellingPrice: parsed.data.approvedSellingPrice },
        ipAddress: req.ip,
      });

      return res.json({ approved: true, product: updatedProduct });
    } catch (err) {
      formatSafeDatabaseLog('POST /api/pricing/approve', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

// 11. Sales Recording (Transactional across sales, sale_items, inventory, stock_movements)
apiRouter.post(
  '/sales',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'employee', 'staff']),
  async (req, res) => {
    const parsed = saleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid sale data.' });
    }
    try {
      const ctx = req.authContext!;
      const d = parsed.data;
      const prod = await getSingleProduct(ctx.businessId!, d.productId);
      if (!prod) {
        return res.status(404).json({ error: 'Product not found in your business.' });
      }

      const unitPrice = Number(prod.sellingPrice);
      const subtotal = Number((unitPrice * d.quantitySold).toFixed(2));
      const saleNumber = `VF-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

      const db = getDb();
      const createdSale = await db.transaction(async (tx) => {
        const [sale] = await tx
          .insert(sales)
          .values({
            businessId: ctx.businessId!,
            saleNumber,
            customerName: d.customerName ?? null,
            status: 'completed',
            paymentStatus: 'paid',
            paymentMethod: d.paymentMethod,
            subtotal: String(subtotal),
            amountPaid: String(subtotal),
            notes: d.channel,
            createdBy: ctx.userId,
          })
          .returning();

        await tx.insert(saleItems).values({
          saleId: sale.id,
          productId: prod.id,
          productName: prod.name,
          productSku: prod.sku,
          quantity: String(d.quantitySold),
          unit: prod.unit,
          unitPrice: String(unitPrice),
        });

        const [inv] = await tx
          .select()
          .from(inventory)
          .where(eq(inventory.productId, prod.id))
          .limit(1);

        if (inv) {
          const prevAvail = Number(inv.quantityAvailable);
          const reserved = Number(inv.quantityReserved);
          const nextAvail = Math.max(reserved, prevAvail - d.quantitySold);

          await tx
            .update(inventory)
            .set({
              quantityAvailable: String(nextAvail),
              lastUpdatedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(inventory.id, inv.id));

          await tx.insert(stockMovements).values({
            productId: prod.id,
            movementType: 'sale',
            quantity: String(d.quantitySold),
            direction: 'out',
            referenceNumber: saleNumber,
            unitCost: String(unitPrice),
            notes: `Sold via ${d.channel}`,
            performedBy: ctx.userId,
          });

          if (nextAvail <= Number(inv.minimumStockLevel)) {
            await tx.insert(notifications).values({
              businessId: ctx.businessId!,
              title: `Low stock after sale: ${prod.name}`,
              message: `Remaining stock (${nextAvail} ${inv.unit}) is at or below minimum ${inv.minimumStockLevel} ${inv.unit}.`,
              notificationType: nextAvail === 0 ? 'out_of_stock' : 'low_stock',
              referenceType: 'product',
              referenceId: prod.id,
              actionUrl: '/inventory',
            });
          }
        }

        return sale;
      });

      await logAudit({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action: 'create',
        entityType: 'sale',
        entityId: createdSale.id,
        description: `Recorded sale ${saleNumber}`,
        ipAddress: req.ip,
      });

      return res.status(201).json({ sale: createdSale });
    } catch (err) {
      formatSafeDatabaseLog('POST /api/sales', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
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
    if (convId) {
      // Strictly verify conversation belongs to this authenticated business
      const [ownedConv] = await db
        .select()
        .from(conversations)
        .where(and(eq(conversations.id, convId), eq(conversations.businessId, ctx.businessId!)))
        .limit(1);
      if (!ownedConv) {
        return res.status(403).json({ error: 'Forbidden: Conversation does not belong to your business.' });
      }
    } else {
      const [newConv] = await db
        .insert(conversations)
        .values({
          businessId: ctx.businessId!,
          userId: ctx.userId,
          title: `Voice Session — ${new Date().toLocaleDateString('en-IN')}`,
          conversationType: 'voice_assistant',
          preferredLanguage: d.language,
          inputMode: 'voice',
          status: 'active',
          contextData: { workflowStep: d.workflowStep },
        })
        .returning();
      convId = newConv.id;
    }

    const startTime = Date.now();
    const aiResult = await processVoiceBusinessTurn({
      message: d.message,
      language: d.language,
      workflowStep: d.workflowStep,
      history: d.history,
      businessName: biz?.name,
    });
    const responseTimeMs = Date.now() - startTime;

    await db.transaction(async (tx) => {
      const [userMsg] = await tx
        .insert(conversationMessages)
        .values({
          conversationId: convId!,
          userId: ctx.userId,
          role: 'user',
          content: d.message,
          messageType: 'voice',
          language: d.language,
        })
        .returning();

      if (d.voiceConsentGranted) {
        await tx.insert(voiceTranscripts).values({
          conversationId: convId!,
          messageId: userMsg.id,
          userId: ctx.userId,
          originalLanguage: d.language,
          transcriptText: d.message,
          transcriptionProvider: 'gemini',
          transcriptionModel: 'gemini-3.5-transcribe',
          processingStatus: 'completed',
        });
      }

      await tx.insert(conversationMessages).values({
        conversationId: convId!,
        userId: ctx.userId,
        role: 'assistant',
        content: aiResult.reply,
        messageType: 'text',
        language: d.language,
        aiModel: 'gemini-4-hydrogen',
        responseTimeMs,
        metadata: {
          needsNumericConfirmation: aiResult.needsNumericConfirmation,
          interpretedAmountInr: aiResult.interpretedAmountInr ?? null,
          amountConfirmed: false,
        },
      });

      const [convRow] = await tx
        .select({ messageCount: conversations.messageCount })
        .from(conversations)
        .where(eq(conversations.id, convId!))
        .limit(1);

      await tx
        .update(conversations)
        .set({
          messageCount: (convRow?.messageCount ?? 0) + 2,
          lastMessageAt: new Date(),
          contextData: {
            workflowStep: aiResult.nextWorkflowStep,
            extractedProduct: aiResult.extractedProduct,
          },
          updatedAt: new Date(),
        })
        .where(and(eq(conversations.id, convId!), eq(conversations.businessId, ctx.businessId!)));
    });

    return res.json({
      conversationId: convId,
      ...aiResult,
    });
  } catch (err) {
    formatSafeDatabaseLog('POST /api/assistant/turn', err);
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Voice assistant processing failed.',
    });
  }
});

apiRouter.post('/assistant/transcribe', aiRateLimit, requireAuth, requireBusinessRole(), async (req, res) => {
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
    const cleanMime =
      typeof mimeType === 'string' && allowedAudio.includes(mimeType.split(';')[0])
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

apiRouter.post('/assistant/tts', aiRateLimit, requireAuth, requireBusinessRole(), async (req, res) => {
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
  if (!UUID_REGEX.test(req.params.id)) {
    return res.status(400).json({ error: 'Invalid transcript ID.' });
  }
  try {
    const ctx = req.authContext!;
    const db = getDb();

    // Verify transcript belongs to a conversation owned by ctx.businessId
    const [vt] = await db
      .select({ id: voiceTranscripts.id })
      .from(voiceTranscripts)
      .innerJoin(conversations, eq(voiceTranscripts.conversationId, conversations.id))
      .where(
        and(
          eq(voiceTranscripts.id, req.params.id),
          eq(conversations.businessId, ctx.businessId!),
        ),
      )
      .limit(1);

    if (!vt) {
      return res.status(404).json({ error: 'Voice transcript not found in your business workspace.' });
    }

    await db.delete(voiceTranscripts).where(eq(voiceTranscripts.id, vt.id));
    return res.json({ deleted: true });
  } catch (err) {
    formatSafeDatabaseLog('DELETE /api/assistant/transcripts/:id', err);
    return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
  }
});

// 13. AI Marketing Studio (Confirmed Facts Only + ai_generations audit link)
apiRouter.post(
  '/marketing/generate',
  aiRateLimit,
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'employee', 'staff']),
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
        const allProds = await getBusinessProducts(ctx.businessId!);
        const prod = allProds.find((p) => p.id === d.productId);
        if (!prod) {
          return res.status(404).json({ error: 'Product not found in your business workspace.' });
        }
        snapshot = {
          name: prod.name,
          category: prod.category,
          materialsSummary: prod.materialsSummary ?? undefined,
          productionMethod: prod.productionMethod ?? undefined,
          craftsmanshipNotes: d.productSnapshot?.craftsmanshipNotes ?? undefined,
          sellingPrice: Number(prod.sellingPrice),
          description: prod.description ?? undefined,
        };
      }

      if (!snapshot) {
        return res.status(400).json({ error: 'Select a product before generating marketing content.' });
      }

      const startMs = Date.now();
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
      const elapsed = Date.now() - startMs;

      const db = getDb();
      const mapped = mapMarketingChannelToDb(d.channel);

      const saved = await db.transaction(async (tx) => {
        const [gen] = await tx
          .insert(aiGenerations)
          .values({
            businessId: ctx.businessId!,
            userId: ctx.userId,
            generationType: 'marketing_content',
            inputPrompt: `${d.channel} (${d.language}, ${d.tone}, ${d.length}) for ${snapshot!.name}`,
            inputData: snapshot as Record<string, unknown>,
            generatedContent: generated.content,
            generatedData: generated as Record<string, unknown>,
            language: d.language,
            aiProvider: 'gemini',
            aiModel: 'gemini-4-hydrogen',
            generationTimeMs: elapsed,
            generationStatus: 'completed',
          })
          .returning();

        const [mkt] = await tx
          .insert(marketingContent)
          .values({
            businessId: ctx.businessId!,
            productId: d.productId ?? null,
            createdBy: ctx.userId,
            aiGenerationId: gen.id,
            title: generated.title,
            contentType: mapped.contentType,
            platform: mapped.platform,
            content: generated.content,
            language: d.language,
            status: 'ready',
            metadata: {
              uiChannel: d.channel,
              tone: d.tone,
              length: d.length,
              confirmedFactsOnly: true,
            },
          })
          .returning();

        return mkt;
      });

      return res.status(201).json({
        marketingContent: {
          ...saved,
          channel: d.channel,
          tone: d.tone,
          length: d.length,
        },
      });
    } catch (err) {
      formatSafeDatabaseLog('POST /api/marketing/generate', err);
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'Marketing generation failed.',
      });
    }
  },
);

apiRouter.patch(
  '/marketing/:id',
  requireAuth,
  requireBusinessRole(['owner', 'manager', 'employee', 'staff']),
  async (req, res) => {
    if (!UUID_REGEX.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid marketing item ID.' });
    }
    const parsed = marketingPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const d = parsed.data;
      const [updated] = await db
        .update(marketingContent)
        .set({
          ...(d.title !== undefined ? { title: d.title } : {}),
          ...(d.content !== undefined ? { content: d.content } : {}),
          ...(d.status !== undefined ? { status: d.status } : {}),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(marketingContent.id, req.params.id),
            eq(marketingContent.businessId, ctx.businessId!),
          ),
        )
        .returning();

      if (!updated) {
        return res.status(404).json({ error: 'Marketing item not found.' });
      }
      return res.json({ marketingContent: updated });
    } catch (err) {
      formatSafeDatabaseLog('PATCH /api/marketing/:id', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

apiRouter.delete(
  '/marketing/:id',
  requireAuth,
  requireBusinessRole(['owner', 'manager']),
  async (req, res) => {
    if (!UUID_REGEX.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid marketing item ID.' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const [deleted] = await db
        .delete(marketingContent)
        .where(
          and(
            eq(marketingContent.id, req.params.id),
            eq(marketingContent.businessId, ctx.businessId!),
          ),
        )
        .returning();
      if (!deleted) {
        return res.status(404).json({ error: 'Marketing item not found.' });
      }
      return res.json({ deleted: true });
    } catch (err) {
      formatSafeDatabaseLog('DELETE /api/marketing/:id', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

// 14. Digital Product Catalogues
apiRouter.post(
  '/catalogues',
  requireAuth,
  requireBusinessRole(['owner', 'manager']),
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

      const { cat, validProductIds } = await db.transaction(async (tx) => {
        const [createdCat] = await tx
          .insert(catalogues)
          .values({
            businessId: ctx.businessId!,
            createdBy: ctx.userId,
            title: d.title,
            description: d.subtitle ?? null,
            slug,
            status: d.isPublic ? 'published' : 'draft',
            isPublic: d.isPublic,
            showPrices: true,
            showBusinessContact: d.includeContactInfo,
            publishedAt: d.isPublic ? new Date() : null,
            themeSettings: {
              styleVariant: d.styleVariant,
              includeBusinessAddress: d.includeBusinessAddress,
            },
          })
          .returning();

        const ownedProds = await tx
          .select({ id: products.id })
          .from(products)
          .where(and(eq(products.businessId, ctx.businessId!), inArray(products.id, d.productIds)));

        const ownedSet = new Set(ownedProds.map((p) => p.id));
        const validIds = d.productIds.filter((id) => ownedSet.has(id));

        for (let i = 0; i < validIds.length; i++) {
          await tx.insert(catalogueItems).values({
            catalogueId: createdCat.id,
            productId: validIds[i],
            displayOrder: i,
            isVisible: true,
          });
        }

        return { cat: createdCat, validProductIds: validIds };
      });

      await logAudit({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action: d.isPublic ? 'publish' : 'create',
        entityType: 'catalogue',
        entityId: cat.id,
        description: `Created catalogue ${cat.title}`,
        ipAddress: req.ip,
      });

      return res.status(201).json({
        catalogue: {
          ...cat,
          subtitle: cat.description,
          styleVariant: d.styleVariant,
          includeContactInfo: cat.showBusinessContact,
          includeBusinessAddress: d.includeBusinessAddress,
          productIds: validProductIds,
        },
      });
    } catch (err) {
      formatSafeDatabaseLog('POST /api/catalogues', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

apiRouter.delete(
  '/catalogues/:id',
  requireAuth,
  requireBusinessRole(['owner', 'manager']),
  async (req, res) => {
    if (!UUID_REGEX.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid catalogue ID.' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const [deleted] = await db
        .delete(catalogues)
        .where(and(eq(catalogues.id, req.params.id), eq(catalogues.businessId, ctx.businessId!)))
        .returning();
      if (!deleted) {
        return res.status(404).json({ error: 'Catalogue not found.' });
      }
      return res.json({ deleted: true });
    } catch (err) {
      formatSafeDatabaseLog('DELETE /api/catalogues/:id', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

// Notifications mark-as-read
apiRouter.patch(
  '/notifications/:id/read',
  requireAuth,
  requireBusinessRole(),
  async (req, res) => {
    if (!UUID_REGEX.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid notification ID.' });
    }
    try {
      const ctx = req.authContext!;
      const db = getDb();
      const [updated] = await db
        .update(notifications)
        .set({
          isRead: true,
          readAt: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(notifications.id, req.params.id),
            eq(notifications.businessId, ctx.businessId!),
          ),
        )
        .returning();
      if (!updated) {
        return res.status(404).json({ error: 'Notification not found.' });
      }
      return res.json({ notification: updated });
    } catch (err) {
      formatSafeDatabaseLog('PATCH /api/notifications/:id/read', err);
      return res.status(500).json({ error: toPublicDatabaseErrorMessage(err) });
    }
  },
);

// 15. Private Supabase Storage Upload, Document Listing & Signed URL Access (Server-Only Secret Key + Business Isolation)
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
  requireBusinessRole(['owner', 'manager', 'employee', 'staff']),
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
      if (buffer.byteLength === 0 || buffer.byteLength > MAX_SIZE_BYTES[bucket]) {
        return res.status(400).json({
          error: `File size invalid. Maximum size is ${Math.round(MAX_SIZE_BYTES[bucket] / (1024 * 1024))} MB.`,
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

      if (bucket === 'product-images' && typeof productId === 'string' && UUID_REGEX.test(productId)) {
        const prod = await getSingleProduct(ctx.businessId!, productId);
        if (prod) {
          const db = getDb();
          await db.insert(productImages).values({
            productId: prod.id,
            storagePath,
            fileName: typeof fileName === 'string' ? fileName.slice(0, 120) : null,
            fileType: mimeType,
            fileSize: buffer.byteLength,
            altText: prod.name,
            isPrimary: true,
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

apiRouter.get('/storage/documents', requireAuth, requireBusinessRole(), async (req, res) => {
  try {
    const ctx = req.authContext!;
    const supabaseAdmin = createSupabaseAdminClient();
    const { data: files, error } = await supabaseAdmin.storage
      .from('business-documents')
      .list(ctx.businessId!, { limit: 50, sortBy: { column: 'created_at', order: 'desc' } });

    if (error) {
      return res.status(502).json({ error: error.message });
    }

    const validFiles = (files ?? []).filter((f) => f.name && !f.name.startsWith('.'));
    const paths = validFiles.map((f) => `${ctx.businessId}/${f.name}`);
    const signedUrls = new Map<string, string>();
    if (paths.length > 0) {
      const { data: signed } = await supabaseAdmin.storage
        .from('business-documents')
        .createSignedUrls(paths, 3600);
      for (const s of signed ?? []) {
        if (s.path && s.signedUrl) signedUrls.set(s.path, s.signedUrl);
      }
    }

    return res.json({
      documents: validFiles.map((f) => {
        const fullPath = `${ctx.businessId}/${f.name}`;
        return {
          name: f.name,
          storagePath: fullPath,
          signedUrl: signedUrls.get(fullPath) || undefined,
          sizeBytes: (f.metadata as Record<string, unknown> | null)?.size as number | undefined,
          mimeType: (f.metadata as Record<string, unknown> | null)?.mimetype as string | undefined,
          createdAt: f.created_at,
        };
      }),
    });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list documents' });
  }
});

apiRouter.get('/storage/signed-url', requireAuth, requireBusinessRole(), async (req, res) => {
  try {
    const ctx = req.authContext!;
    const bucket = String(req.query.bucket || '');
    const storagePath = String(req.query.path || '');

    if (!ALLOWED_BUCKETS.has(bucket)) {
      return res.status(400).json({ error: 'Invalid bucket.' });
    }
    if (!isSafeBusinessStoragePath(ctx.businessId!, storagePath)) {
      return res.status(403).json({
        error: 'Forbidden: Storage object does not belong to your business or has an invalid path.',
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
  requireBusinessRole(['owner', 'manager']),
  async (req, res) => {
    try {
      const ctx = req.authContext!;
      const { bucket, storagePath } = req.body ?? {};
      if (!ALLOWED_BUCKETS.has(bucket) || typeof storagePath !== 'string') {
        return res.status(400).json({ error: 'Invalid bucket or storagePath.' });
      }
      if (!isSafeBusinessStoragePath(ctx.businessId!, storagePath)) {
        return res.status(403).json({ error: 'Forbidden: Cannot delete another business’s file.' });
      }

      const supabaseAdmin = createSupabaseAdminClient();
      const { error } = await supabaseAdmin.storage.from(bucket).remove([storagePath]);
      if (error) {
        return res.status(502).json({ error: error.message });
      }

      if (bucket === 'product-images') {
        const db = getDb();
        const bizProds = await db
          .select({ id: products.id })
          .from(products)
          .where(eq(products.businessId, ctx.businessId!));
        const prodIds = bizProds.map((p) => p.id);
        if (prodIds.length > 0) {
          await db
            .delete(productImages)
            .where(
              and(
                inArray(productImages.productId, prodIds),
                eq(productImages.storagePath, storagePath),
              ),
            );
        }
      }

      return res.json({ deleted: true });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Delete failed' });
    }
  },
);
