import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '../../db/index.ts';
import {
  businesses,
  businessMembers,
  products,
  productImages,
  suppliers,
  supplierMaterials,
  materialPrices,
  inventory,
  costRecords,
  pricingRecommendations,
  salesRecords,
  conversations,
  conversationMessages,
  voiceTranscripts,
  marketingContents,
  catalogues,
  catalogueProducts,
  notifications,
  auditLogs,
} from '../../db/schema.ts';

/**
 * Business-scoped Drizzle repository layer.
 * Every query requires an explicit businessId verified by server-side RBAC middleware.
 */

export async function logAudit(params: {
  businessId?: string | null;
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}) {
  const db = getDb();
  await db.insert(auditLogs).values({
    businessId: params.businessId ?? null,
    userId: params.userId ?? null,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId ?? null,
    metadata: params.metadata ?? null,
    ipAddress: params.ipAddress ?? null,
  });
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
    .where(eq(businessMembers.userId, userId));

  return memberRows.map((r) => ({
    ...r.business,
    role: r.role,
  }));
}

export async function getBusinessById(businessId: string) {
  const db = getDb();
  const [biz] = await db
    .select()
    .from(businesses)
    .where(eq(businesses.id, businessId))
    .limit(1);
  return biz ?? null;
}

export async function getBusinessProducts(businessId: string) {
  const db = getDb();
  const rows = await db
    .select()
    .from(products)
    .where(eq(products.businessId, businessId))
    .orderBy(desc(products.updatedAt));

  const images = await db
    .select()
    .from(productImages)
    .where(eq(productImages.businessId, businessId));

  return rows.map((p) => ({
    ...p,
    unitCost: Number(p.unitCost),
    sellingPrice: Number(p.sellingPrice),
    estimatedProductionHours: p.estimatedProductionHours
      ? Number(p.estimatedProductionHours)
      : null,
    images: images.filter((img) => img.productId === p.id),
  }));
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

  const mats = await db
    .select()
    .from(supplierMaterials)
    .where(eq(supplierMaterials.businessId, businessId));

  const history = await db
    .select()
    .from(materialPrices)
    .where(eq(materialPrices.businessId, businessId))
    .orderBy(desc(materialPrices.recordedAt))
    .limit(50);

  return {
    suppliers: sups.map((s) => ({
      ...s,
      latitude: s.latitude ? Number(s.latitude) : null,
      longitude: s.longitude ? Number(s.longitude) : null,
      materials: mats
        .filter((m) => m.supplierId === s.id)
        .map((m) => ({
          ...m,
          previousPrice: m.previousPrice ? Number(m.previousPrice) : null,
          currentPrice: Number(m.currentPrice),
        })),
    })),
    priceHistory: history.map((h) => ({
      ...h,
      oldPrice: Number(h.oldPrice),
      newPrice: Number(h.newPrice),
      percentageChange: Number(h.percentageChange),
    })),
  };
}

export async function getBusinessInventory(businessId: string) {
  const db = getDb();
  const rows = await db
    .select()
    .from(inventory)
    .where(eq(inventory.businessId, businessId))
    .orderBy(desc(inventory.lastUpdatedAt));

  return rows.map((r) => ({
    ...r,
    quantityAvailable: Number(r.quantityAvailable),
    minimumStockLevel: Number(r.minimumStockLevel),
    purchasePrice: Number(r.purchasePrice),
  }));
}

export async function getBusinessCostAndPricing(businessId: string) {
  const db = getDb();
  const costs = await db
    .select()
    .from(costRecords)
    .where(eq(costRecords.businessId, businessId))
    .orderBy(desc(costRecords.createdAt))
    .limit(50);

  const recs = await db
    .select()
    .from(pricingRecommendations)
    .where(eq(pricingRecommendations.businessId, businessId))
    .orderBy(desc(pricingRecommendations.createdAt))
    .limit(50);

  return {
    costRecords: costs.map((c) => ({
      ...c,
      rawMaterialCost: Number(c.rawMaterialCost),
      labourCost: Number(c.labourCost),
      packagingCost: Number(c.packagingCost),
      transportationCost: Number(c.transportationCost),
      otherExpenses: Number(c.otherExpenses),
      totalBatchCost: Number(c.totalBatchCost),
      unitCost: Number(c.unitCost),
    })),
    recommendations: recs.map((r) => ({
      ...r,
      markupPercent: r.markupPercent ? Number(r.markupPercent) : null,
      targetMarginPercent: r.targetMarginPercent ? Number(r.targetMarginPercent) : null,
      unitCost: Number(r.unitCost),
      suggestedSellingPrice: Number(r.suggestedSellingPrice),
      expectedProfitPerUnit: Number(r.expectedProfitPerUnit),
      effectiveMarginPercent: Number(r.effectiveMarginPercent),
    })),
  };
}

export async function getBusinessSalesAndAnalytics(businessId: string) {
  const db = getDb();
  const sales = await db
    .select()
    .from(salesRecords)
    .where(eq(salesRecords.businessId, businessId))
    .orderBy(desc(salesRecords.saleDate));

  const notifs = await db
    .select()
    .from(notifications)
    .where(eq(notifications.businessId, businessId))
    .orderBy(desc(notifications.createdAt))
    .limit(20);

  return {
    sales: sales.map((s) => ({
      ...s,
      unitSellingPrice: Number(s.unitSellingPrice),
      totalRevenue: Number(s.totalRevenue),
      estimatedCost: Number(s.estimatedCost),
      estimatedProfit: Number(s.estimatedProfit),
    })),
    notifications: notifs,
  };
}

export async function getBusinessConversations(businessId: string) {
  const db = getDb();
  const convs = await db
    .select()
    .from(conversations)
    .where(eq(conversations.businessId, businessId))
    .orderBy(desc(conversations.updatedAt))
    .limit(30);

  const msgs = await db
    .select()
    .from(conversationMessages)
    .where(eq(conversationMessages.businessId, businessId))
    .orderBy(conversationMessages.createdAt);

  const transcripts = await db
    .select()
    .from(voiceTranscripts)
    .where(eq(voiceTranscripts.businessId, businessId))
    .orderBy(desc(voiceTranscripts.createdAt))
    .limit(50);

  return {
    conversations: convs.map((c) => ({
      ...c,
      messages: msgs.filter((m) => m.conversationId === c.id),
    })),
    transcripts,
  };
}

export async function getBusinessMarketing(businessId: string) {
  const db = getDb();
  return db
    .select()
    .from(marketingContents)
    .where(eq(marketingContents.businessId, businessId))
    .orderBy(desc(marketingContents.createdAt));
}

export async function getBusinessCatalogues(businessId: string) {
  const db = getDb();
  const cats = await db
    .select()
    .from(catalogues)
    .where(eq(catalogues.businessId, businessId))
    .orderBy(desc(catalogues.updatedAt));

  const links = await db
    .select()
    .from(catalogueProducts)
    .where(eq(catalogueProducts.businessId, businessId));

  return cats.map((c) => ({
    ...c,
    productIds: links
      .filter((l) => l.catalogueId === c.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((l) => l.productId),
  }));
}
