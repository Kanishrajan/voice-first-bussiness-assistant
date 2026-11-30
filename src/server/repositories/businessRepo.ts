import { and, desc, eq, inArray } from 'drizzle-orm';
import { getDb } from '../../db/index.ts';
import {
  aiGenerations,
  auditLogs,
  businesses,
  businessMembers,
  businessSettings,
  catalogueItems,
  catalogues,
  conversationMessages,
  conversations,
  expenses,
  inventory,
  marketingContent,
  notifications,
  productCosts,
  productImages,
  productMaterials,
  products,
  saleItems,
  sales,
  supplierPriceHistory,
  supplierProducts,
  suppliers,
  voiceTranscripts,
} from '../../db/schema.ts';
import {
  createSupabaseAdminClient,
  isServerSupabaseConfigured,
} from '../../lib/supabase/server.ts';
import type { BusinessProfile } from '../../types/voicefirst.ts';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const VALID_AUDIT_ACTIONS = new Set([
  'create',
  'update',
  'delete',
  'view',
  'login',
  'logout',
  'export',
  'import',
  'publish',
  'archive',
  'restore',
  'other',
]);

/**
 * Business-scoped Drizzle repository layer aligned with the 35-table Supabase PostgreSQL schema.
 * Every query requires an explicit businessId verified by server-side RBAC middleware.
 */

export async function logAudit(params: {
  businessId?: string | null;
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  description?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}) {
  try {
    const db = getDb();
    const normalizedAction = VALID_AUDIT_ACTIONS.has(params.action) ? params.action : 'other';
    const validEntityId =
      params.entityId && UUID_REGEX.test(params.entityId) ? params.entityId : null;
    await db.insert(auditLogs).values({
      businessId: params.businessId ?? null,
      userId: params.userId ?? null,
      action: normalizedAction,
      entityType: params.entityType,
      entityId: validEntityId,
      description: params.description ?? null,
      metadata: params.metadata ?? {},
      ipAddress: params.ipAddress && /^[\da-fA-F:.]+$/.test(params.ipAddress) ? params.ipAddress : null,
    });
  } catch (err) {
    console.error('[VoiceFirst Audit Warning]', err instanceof Error ? err.message : err);
  }
}

function mapBusinessRow(
  biz: typeof businesses.$inferSelect,
  settings?: typeof businessSettings.$inferSelect | null,
): BusinessProfile {
  const prefs = (settings?.notificationPreferences ?? {}) as Record<string, unknown>;
  const meta = (prefs.workspaceMeta ?? {}) as Record<string, unknown>;
  return {
    id: biz.id,
    ownerId: biz.ownerId,
    name: biz.businessName,
    businessType: biz.businessType || 'Artisan Workshop',
    category: typeof meta.category === 'string' ? meta.category : 'Handmade products',
    description: biz.description,
    city: biz.city,
    state: biz.state,
    postalCode: biz.postalCode,
    address: biz.addressLine,
    latitude: typeof meta.latitude === 'number' ? meta.latitude : null,
    longitude: typeof meta.longitude === 'number' ? meta.longitude : null,
    locationConsent: Boolean(meta.locationConsent ?? Boolean(biz.addressLine)),
    phone: biz.phone,
    email: biz.email,
    website: biz.website,
    gstRegistered: settings?.gstRegistered ?? false,
    gstNumber: settings?.gstNumber ?? null,
    currency: settings?.currency || 'INR',
    preferredLanguage: settings?.preferredLanguage || 'ta-en',
    isSampleData: false,
  };
}

export async function getUserBusinesses(userId: string) {
  const db = getDb();
  const memberRows = await db
    .select({
      business: businesses,
      role: businessMembers.role,
    })
    .from(businessMembers)
    .innerJoin(businesses, eq(businessMembers.businessId, businesses.id))
    .where(
      and(
        eq(businessMembers.userId, userId),
        eq(businessMembers.invitationStatus, 'active'),
      ),
    );

  const ownedRows = await db
    .select()
    .from(businesses)
    .where(eq(businesses.ownerId, userId));

  const merged = new Map<string, { business: typeof businesses.$inferSelect; role: string }>();
  for (const r of memberRows) {
    merged.set(r.business.id, r);
  }
  for (const b of ownedRows) {
    if (!merged.has(b.id)) {
      merged.set(b.id, { business: b, role: 'owner' });
    }
  }

  const bizIds = Array.from(merged.keys());
  const settingsRows =
    bizIds.length > 0
      ? await db.select().from(businessSettings).where(inArray(businessSettings.businessId, bizIds))
      : [];

  return Array.from(merged.values()).map((entry) => {
    const st = settingsRows.find((s) => s.businessId === entry.business.id) ?? null;
    return {
      ...mapBusinessRow(entry.business, st),
      role: entry.role,
    };
  });
}

export async function getBusinessById(businessId: string): Promise<BusinessProfile | null> {
  const db = getDb();
  const [biz] = await db
    .select()
    .from(businesses)
    .where(eq(businesses.id, businessId))
    .limit(1);
  if (!biz) return null;

  const [settings] = await db
    .select()
    .from(businessSettings)
    .where(eq(businessSettings.businessId, businessId))
    .limit(1);

  return mapBusinessRow(biz, settings ?? null);
}

async function generateSignedProductImageUrls(
  images: Array<typeof productImages.$inferSelect>,
): Promise<Map<string, string>> {
  const signedMap = new Map<string, string>();
  const storagePaths = Array.from(
    new Set(
      images
        .map((i) => i.storagePath)
        .filter((p): p is string => Boolean(p && !p.startsWith('http') && !p.startsWith('/'))),
    ),
  );
  if (storagePaths.length === 0 || !isServerSupabaseConfigured()) {
    return signedMap;
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data } = await admin.storage
      .from('product-images')
      .createSignedUrls(storagePaths, 3600);
    if (Array.isArray(data)) {
      for (const item of data) {
        if (item.path && item.signedUrl) {
          signedMap.set(item.path, item.signedUrl);
        }
      }
    }
  } catch (err) {
    console.warn('[VoiceFirst Storage Sign Warning]', err instanceof Error ? err.message : err);
  }
  return signedMap;
}

export async function getBusinessProducts(businessId: string) {
  const db = getDb();
  const rows = await db
    .select()
    .from(products)
    .where(eq(products.businessId, businessId))
    .orderBy(desc(products.updatedAt));

  if (rows.length === 0) return [];
  const productIds = rows.map((r) => r.id);

  const [images, costs, invRows, mats, pendingPricing] = await Promise.all([
    db
      .select()
      .from(productImages)
      .where(inArray(productImages.productId, productIds))
      .orderBy(productImages.displayOrder),
    db
      .select()
      .from(productCosts)
      .where(inArray(productCosts.productId, productIds))
      .orderBy(desc(productCosts.calculatedAt)),
    db
      .select()
      .from(inventory)
      .where(inArray(inventory.productId, productIds)),
    db
      .select()
      .from(productMaterials)
      .where(inArray(productMaterials.productId, productIds)),
    db
      .select()
      .from(aiGenerations)
      .where(
        and(
          eq(aiGenerations.businessId, businessId),
          eq(aiGenerations.generationType, 'pricing_suggestion'),
        ),
      ),
  ]);

  const signedMap = await generateSignedProductImageUrls(images);

  const pendingProductIds = new Set<string>();
  for (const gen of pendingPricing) {
    const data = gen.generatedData as Record<string, unknown>;
    if (data?.approvalStatus === 'pending_approval' && typeof data.productId === 'string') {
      pendingProductIds.add(data.productId);
    }
  }

  return rows.map((p) => {
    const latestCost = costs.find((c) => c.productId === p.id);
    const inv = invRows.find((i) => i.productId === p.id);
    const pMats = mats.filter((m) => m.productId === p.id);
    const pImgs = images
      .filter((img) => img.productId === p.id)
      .map((img) => {
        const signed = signedMap.get(img.storagePath) || null;
        return {
          id: img.id,
          storageBucket: 'product-images',
          storagePath: img.storagePath,
          signedUrl: signed,
          localAssetUrl: signed || img.imageUrl || null,
          altText: img.altText,
          isPrimary: img.isPrimary,
        };
      });

    const primaryImg = pImgs.find((i) => i.isPrimary) || pImgs[0];
    const unitCost = latestCost ? Number(latestCost.costPerUnit ?? 0) : 0;

    return {
      id: p.id,
      businessId: p.businessId,
      name: p.name,
      sku: p.sku,
      category: p.category || 'Handicraft',
      unit: p.unit,
      description: p.description,
      productionMethod: latestCost?.notes || null,
      materialsSummary:
        pMats.length > 0
          ? pMats.map((m) => `${m.materialName} (${m.quantity} ${m.unit})`).join(', ')
          : null,
      unitCost,
      sellingPrice: Number(p.sellingPrice),
      stockQuantity: inv ? Number(inv.quantityAvailable) : 0,
      minimumStockLevel: inv ? Number(inv.minimumStockLevel) : 5,
      status: p.status as 'active' | 'inactive' | 'archived',
      needsPriceReview: pendingProductIds.has(p.id),
      isSampleData: false,
      imageUrl: primaryImg?.signedUrl || primaryImg?.localAssetUrl || undefined,
      images: pImgs,
      materials: pMats.map((m) => ({
        id: m.id,
        productId: m.productId,
        materialName: m.materialName,
        materialCategory: m.materialCategory,
        quantity: Number(m.quantity),
        unit: m.unit,
        costPerUnit: Number(m.costPerUnit),
        totalCost: Number(m.totalCost ?? 0),
        supplierName: m.supplierName,
        notes: m.notes,
      })),
      updatedAt: p.updatedAt?.toISOString(),
    };
  });
}

export async function getSingleProduct(businessId: string, productId: string) {
  const db = getDb();
  const [row] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, productId), eq(products.businessId, businessId)))
    .limit(1);
  return row ?? null;
}

export async function getBusinessSuppliers(businessId: string) {
  const db = getDb();
  const sups = await db
    .select()
    .from(suppliers)
    .where(eq(suppliers.businessId, businessId))
    .orderBy(desc(suppliers.updatedAt));

  if (sups.length === 0) {
    return { suppliers: [], priceHistory: [] };
  }

  const supIds = sups.map((s) => s.id);
  const mats = await db
    .select()
    .from(supplierProducts)
    .where(inArray(supplierProducts.supplierId, supIds));

  const matIds = mats.map((m) => m.id);
  const history =
    matIds.length > 0
      ? await db
          .select()
          .from(supplierPriceHistory)
          .where(inArray(supplierPriceHistory.supplierProductId, matIds))
          .orderBy(desc(supplierPriceHistory.recordedAt))
          .limit(50)
      : [];

  return {
    suppliers: sups.map((s) => ({
      id: s.id,
      businessId: s.businessId,
      name: s.supplierName,
      contactName: s.contactPerson,
      phone: s.phone,
      email: s.email,
      city: s.city,
      state: s.state,
      address: s.addressLine,
      gstNumber: s.gstNumber,
      paymentTerms: s.paymentTerms,
      status: s.status as 'active' | 'inactive' | 'blocked',
      notes: s.notes,
      isSampleData: false,
      materials: mats
        .filter((m) => m.supplierId === s.id)
        .map((m) => {
          const lastHist = history.find((h) => h.supplierProductId === m.id);
          return {
            id: m.id,
            materialName: m.materialName,
            materialCategory: m.materialCategory,
            unit: m.unit,
            previousPrice: lastHist?.previousPrice ? Number(lastHist.previousPrice) : null,
            currentPrice: Number(m.unitPrice),
            minimumOrderQuantity: Number(m.minimumOrderQuantity),
            availableQuantity: m.availableQuantity != null ? Number(m.availableQuantity) : null,
            leadTimeDays: m.leadTimeDays,
            isAvailable: m.isAvailable,
            lastUpdatedAt: (m.lastPriceUpdatedAt ?? m.updatedAt ?? new Date()).toISOString(),
          };
        }),
    })),
    priceHistory: history.map((h) => ({
      id: h.id,
      supplierMaterialId: h.supplierProductId,
      oldPrice: Number(h.previousPrice ?? h.newPrice),
      newPrice: Number(h.newPrice),
      percentageChange: Number(h.priceChangePercentage ?? 0),
      reason: h.changeReason ?? undefined,
      recordedAt: h.recordedAt.toISOString(),
    })),
  };
}

export async function getBusinessInventory(businessId: string) {
  const db = getDb();
  const prodRows = await db
    .select()
    .from(products)
    .where(eq(products.businessId, businessId));

  if (prodRows.length === 0) return [];
  const prodIds = prodRows.map((p) => p.id);

  const [invRows, costs] = await Promise.all([
    db.select().from(inventory).where(inArray(inventory.productId, prodIds)).orderBy(desc(inventory.lastUpdatedAt)),
    db.select().from(productCosts).where(inArray(productCosts.productId, prodIds)).orderBy(desc(productCosts.calculatedAt)),
  ]);

  return invRows.map((r) => {
    const prod = prodRows.find((p) => p.id === r.productId);
    const cost = costs.find((c) => c.productId === r.productId);
    return {
      id: r.id,
      businessId,
      productId: r.productId,
      materialName: prod?.name || 'Inventory Item',
      unit: r.unit,
      quantityAvailable: Number(r.quantityAvailable),
      quantityReserved: Number(r.quantityReserved),
      minimumStockLevel: Number(r.minimumStockLevel),
      purchasePrice: cost ? Number(cost.costPerUnit ?? 0) : 0,
      lastUpdatedAt: (r.lastUpdatedAt ?? r.updatedAt ?? new Date()).toISOString(),
      isSampleData: false,
    };
  });
}

export async function getBusinessCostAndPricing(businessId: string) {
  const db = getDb();
  const prodRows = await db
    .select()
    .from(products)
    .where(eq(products.businessId, businessId));

  const prodIds = prodRows.map((p) => p.id);
  const costs =
    prodIds.length > 0
      ? await db
          .select()
          .from(productCosts)
          .where(inArray(productCosts.productId, prodIds))
          .orderBy(desc(productCosts.calculatedAt))
          .limit(50)
      : [];

  const recs = await db
    .select()
    .from(aiGenerations)
    .where(
      and(
        eq(aiGenerations.businessId, businessId),
        eq(aiGenerations.generationType, 'pricing_suggestion'),
      ),
    )
    .orderBy(desc(aiGenerations.createdAt))
    .limit(50);

  return {
    costRecords: costs.map((c) => ({
      id: c.id,
      productId: c.productId,
      batchQuantity: Number(c.productionQuantity),
      rawMaterialCost: Number(c.materialCost),
      labourCost: Number(c.labourCost),
      electricityCost: Number(c.electricityCost),
      packagingCost: Number(c.packagingCost),
      transportationCost: Number(c.transportationCost),
      otherExpenses: Number(c.otherCost) + Number(c.overheadCost),
      totalBatchCost: Number(c.totalCost ?? 0),
      unitCost: Number(c.costPerUnit ?? 0),
      createdAt: (c.createdAt ?? new Date()).toISOString(),
    })),
    recommendations: recs.map((r) => {
      const d = (r.generatedData ?? {}) as Record<string, unknown>;
      const prod = prodRows.find((p) => p.id === d.productId);
      return {
        id: r.id,
        productId: String(d.productId || ''),
        productName: (typeof d.productName === 'string' ? d.productName : prod?.name) || 'Product',
        method: String(d.method || 'markup'),
        markupPercent: typeof d.markupPercent === 'number' ? d.markupPercent : null,
        targetMarginPercent: typeof d.targetMarginPercent === 'number' ? d.targetMarginPercent : null,
        unitCost: Number(d.unitCost ?? 0),
        suggestedSellingPrice: Number(d.suggestedSellingPrice ?? 0),
        expectedProfitPerUnit: Number(d.expectedProfitPerUnit ?? 0),
        effectiveMarginPercent: Number(d.effectiveMarginPercent ?? 0),
        triggerReason: typeof d.triggerReason === 'string' ? d.triggerReason : r.inputPrompt,
        status: (d.approvalStatus as 'pending_approval' | 'approved' | 'dismissed') || 'pending_approval',
      };
    }),
  };
}

export async function getBusinessSalesAndAnalytics(businessId: string) {
  const db = getDb();
  const [salesRows, expenseRows, notifs, prodRows] = await Promise.all([
    db
      .select()
      .from(sales)
      .where(eq(sales.businessId, businessId))
      .orderBy(desc(sales.saleDate))
      .limit(100),
    db
      .select()
      .from(expenses)
      .where(eq(expenses.businessId, businessId))
      .orderBy(desc(expenses.expenseDate))
      .limit(100),
    db
      .select()
      .from(notifications)
      .where(and(eq(notifications.businessId, businessId), eq(notifications.isArchived, false)))
      .orderBy(desc(notifications.createdAt))
      .limit(25),
    db.select().from(products).where(eq(products.businessId, businessId)),
  ]);

  const saleIds = salesRows.map((s) => s.id);
  const prodIds = prodRows.map((p) => p.id);

  const [items, costs] = await Promise.all([
    saleIds.length > 0
      ? db.select().from(saleItems).where(inArray(saleItems.saleId, saleIds))
      : Promise.resolve([]),
    prodIds.length > 0
      ? db
          .select()
          .from(productCosts)
          .where(inArray(productCosts.productId, prodIds))
          .orderBy(desc(productCosts.calculatedAt))
      : Promise.resolve([]),
  ]);

  const mappedSales = salesRows.map((s) => {
    const firstItem = items.find((i) => i.saleId === s.id);
    const qty = firstItem ? Number(firstItem.quantity) : 1;
    const unitSellingPrice = firstItem ? Number(firstItem.unitPrice) : Number(s.subtotal);
    const totalRevenue = Number(s.totalAmount ?? s.subtotal);
    const costRec = firstItem?.productId
      ? costs.find((c) => c.productId === firstItem.productId)
      : undefined;
    const unitCost = costRec ? Number(costRec.costPerUnit ?? 0) : 0;
    const estimatedCost = Number((unitCost * qty).toFixed(2));
    const estimatedProfit = Number((totalRevenue - estimatedCost).toFixed(2));

    return {
      id: s.id,
      saleNumber: s.saleNumber,
      productId: firstItem?.productId ?? null,
      productName: firstItem?.productName ?? 'Sale',
      quantitySold: qty,
      unitSellingPrice,
      totalRevenue,
      estimatedCost,
      estimatedProfit,
      channel: s.notes || s.paymentMethod || 'Direct Workshop',
      paymentStatus: s.paymentStatus,
      saleDate: s.saleDate.toISOString(),
    };
  });

  return {
    sales: mappedSales,
    expenses: expenseRows.map((e) => ({
      id: e.id,
      category: e.category,
      title: e.title,
      amount: Number(e.amount),
      expenseDate: String(e.expenseDate),
      vendorName: e.vendorName,
      paymentStatus: e.paymentStatus,
    })),
    notifications: notifs.map((n) => ({
      id: n.id,
      type: n.notificationType,
      priority: n.priority,
      title: n.title,
      message: n.message,
      isRead: n.isRead,
      actionUrl: n.actionUrl,
      createdAt: n.createdAt.toISOString(),
    })),
  };
}

export async function getBusinessConversations(businessId: string) {
  const db = getDb();
  const convs = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.businessId, businessId), eq(conversations.status, 'active')))
    .orderBy(desc(conversations.updatedAt))
    .limit(30);

  if (convs.length === 0) {
    return { conversations: [], transcripts: [] };
  }

  const convIds = convs.map((c) => c.id);
  const [msgs, transcripts] = await Promise.all([
    db
      .select()
      .from(conversationMessages)
      .where(inArray(conversationMessages.conversationId, convIds))
      .orderBy(conversationMessages.createdAt),
    db
      .select()
      .from(voiceTranscripts)
      .where(inArray(voiceTranscripts.conversationId, convIds))
      .orderBy(desc(voiceTranscripts.createdAt))
      .limit(50),
  ]);

  return {
    conversations: convs.map((c) => {
      const ctx = (c.contextData ?? {}) as Record<string, unknown>;
      return {
        id: c.id,
        title: c.title || 'Voice Business Session',
        language: c.preferredLanguage || 'ta-en',
        workflowStep: typeof ctx.workflowStep === 'string' ? ctx.workflowStep : 'business',
        extractedDraft:
          ctx.extractedProduct && typeof ctx.extractedProduct === 'object'
            ? (ctx.extractedProduct as Record<string, unknown>)
            : null,
        messages: msgs
          .filter((m) => m.conversationId === c.id)
          .map((m) => {
            const meta = (m.metadata ?? {}) as Record<string, unknown>;
            return {
              id: m.id,
              role: m.role as 'user' | 'assistant' | 'system',
              content: m.content,
              needsNumericConfirmation: Boolean(meta.needsNumericConfirmation),
              interpretedAmountInr:
                meta.interpretedAmountInr != null ? String(meta.interpretedAmountInr) : null,
              createdAt: m.createdAt.toISOString(),
            };
          }),
      };
    }),
    transcripts: transcripts.map((vt) => ({
      id: vt.id,
      language: vt.originalLanguage || vt.detectedLanguage || 'ta-en',
      rawTranscript: vt.transcriptText,
      createdAt: vt.createdAt.toISOString(),
    })),
  };
}

export async function getBusinessMarketing(businessId: string) {
  const db = getDb();
  const rows = await db
    .select()
    .from(marketingContent)
    .where(eq(marketingContent.businessId, businessId))
    .orderBy(desc(marketingContent.createdAt));

  return rows.map((m) => {
    const meta = (m.metadata ?? {}) as Record<string, unknown>;
    return {
      id: m.id,
      productId: m.productId,
      channel:
        typeof meta.uiChannel === 'string'
          ? meta.uiChannel
          : m.platform || m.contentType,
      platform: m.platform,
      language: m.language,
      tone: typeof meta.tone === 'string' ? meta.tone : 'warm_artisan',
      length: typeof meta.length === 'string' ? meta.length : 'medium',
      title: m.title,
      content: m.content,
      status: m.status,
      createdAt: m.createdAt.toISOString(),
    };
  });
}

export async function getBusinessCatalogues(businessId: string) {
  const db = getDb();
  const cats = await db
    .select()
    .from(catalogues)
    .where(eq(catalogues.businessId, businessId))
    .orderBy(desc(catalogues.updatedAt));

  if (cats.length === 0) return [];
  const catIds = cats.map((c) => c.id);

  const items = await db
    .select()
    .from(catalogueItems)
    .where(inArray(catalogueItems.catalogueId, catIds));

  return cats.map((c) => {
    const theme = (c.themeSettings ?? {}) as Record<string, unknown>;
    return {
      id: c.id,
      title: c.title,
      subtitle: c.description,
      slug: c.slug,
      styleVariant:
        (theme.styleVariant as 'brutalist_grid' | 'artisan_editorial' | 'compact_wholesale') ||
        'brutalist_grid',
      status: c.status as 'draft' | 'published' | 'archived',
      isPublic: c.isPublic,
      includeContactInfo: c.showBusinessContact,
      includeBusinessAddress: Boolean(theme.includeBusinessAddress),
      viewCount: c.viewCount,
      productIds: items
        .filter((l) => l.catalogueId === c.id)
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .map((l) => l.productId),
      isSampleData: false,
    };
  });
}
