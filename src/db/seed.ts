import 'dotenv/config';
import { getDb, closeDb } from './index.ts';
import {
  profiles,
  businesses,
  businessMembers,
  suppliers,
  supplierMaterials,
  materialPrices,
  inventory,
  products,
  productImages,
  costRecords,
  pricingRecommendations,
  salesRecords,
  marketingContents,
  catalogues,
  catalogueProducts,
  notifications,
} from './schema.ts';
import {
  DEMO_BUSINESS,
  DEMO_OWNER_ID,
  DEMO_SUPPLIERS,
  DEMO_INVENTORY,
  DEMO_PRODUCTS,
  DEMO_SALES,
  DEMO_RECOMMENDATIONS,
  DEMO_MARKETING,
} from '../server/data/demoData.ts';

async function seed() {
  const db = getDb();
  console.log('Seeding VoiceFirst demonstration business: Madurai Handcraft Works...');

  // Note: In Supabase, profiles.id links to an auth.users row if FK exists; our schema keeps profiles.id independent
  // of auth.users FK so demo data can be seeded cleanly without creating mock auth credentials.
  await db
    .insert(profiles)
    .values({
      id: DEMO_OWNER_ID,
      email: 'demo-artisan@maduraihandcraft.example',
      fullName: 'Meenakshi Sundaram (Sample)',
      preferredLanguage: 'ta-en',
      onboardingCompleted: true,
      voiceConsentGiven: true,
      voiceConsentAt: new Date(),
    })
    .onConflictDoNothing();

  await db
    .insert(businesses)
    .values({
      id: DEMO_BUSINESS.id,
      ownerId: DEMO_OWNER_ID,
      name: DEMO_BUSINESS.name,
      businessType: DEMO_BUSINESS.businessType,
      category: DEMO_BUSINESS.category,
      description: DEMO_BUSINESS.description,
      city: DEMO_BUSINESS.city,
      state: DEMO_BUSINESS.state,
      address: DEMO_BUSINESS.address,
      latitude: String(DEMO_BUSINESS.latitude),
      longitude: String(DEMO_BUSINESS.longitude),
      locationConsent: true,
      phone: DEMO_BUSINESS.phone,
      email: DEMO_BUSINESS.email,
      currency: 'INR',
      preferredLanguage: DEMO_BUSINESS.preferredLanguage,
      isSampleData: true,
    })
    .onConflictDoNothing();

  await db
    .insert(businessMembers)
    .values({
      businessId: DEMO_BUSINESS.id,
      userId: DEMO_OWNER_ID,
      role: 'owner',
    })
    .onConflictDoNothing();

  for (const sup of DEMO_SUPPLIERS) {
    await db
      .insert(suppliers)
      .values({
        id: sup.id,
        businessId: sup.businessId,
        name: sup.name,
        contactName: sup.contactName,
        phone: sup.phone,
        email: sup.email,
        city: sup.city,
        state: sup.state,
        address: sup.address,
        latitude: String(sup.latitude),
        longitude: String(sup.longitude),
        notes: sup.notes,
        isSampleData: true,
      })
      .onConflictDoNothing();

    for (const mat of sup.materials) {
      await db
        .insert(supplierMaterials)
        .values({
          id: mat.id,
          businessId: sup.businessId,
          supplierId: sup.id,
          materialName: mat.materialName,
          unit: mat.unit,
          previousPrice: String(mat.previousPrice),
          currentPrice: String(mat.currentPrice),
          currency: 'INR',
        })
        .onConflictDoNothing();

      if (mat.previousPrice !== mat.currentPrice) {
        const pct = (((mat.currentPrice - mat.previousPrice) / mat.previousPrice) * 100).toFixed(2);
        await db.insert(materialPrices).values({
          businessId: sup.businessId,
          supplierMaterialId: mat.id,
          oldPrice: String(mat.previousPrice),
          newPrice: String(mat.currentPrice),
          percentageChange: pct,
          reason: 'Sample historical foundry & loom price update',
        });
      }
    }
  }

  for (const item of DEMO_INVENTORY) {
    await db
      .insert(inventory)
      .values({
        id: item.id,
        businessId: item.businessId,
        materialName: item.materialName,
        unit: item.unit,
        quantityAvailable: String(item.quantityAvailable),
        minimumStockLevel: String(item.minimumStockLevel),
        purchasePrice: String(item.purchasePrice),
        supplierId: item.supplierId,
        isSampleData: true,
      })
      .onConflictDoNothing();
  }

  for (const prod of DEMO_PRODUCTS) {
    await db
      .insert(products)
      .values({
        id: prod.id,
        businessId: prod.businessId,
        name: prod.name,
        sku: prod.sku,
        category: prod.category,
        description: prod.description,
        productionMethod: prod.productionMethod,
        craftsmanshipNotes: prod.craftsmanshipNotes,
        materialsSummary: prod.materialsSummary,
        unitCost: String(prod.unitCost),
        sellingPrice: String(prod.sellingPrice),
        stockQuantity: prod.stockQuantity,
        estimatedProductionHours: String(prod.estimatedProductionHours),
        primarySupplierId: prod.primarySupplierId,
        status: prod.status,
        createdViaVoice: prod.createdViaVoice,
        isSampleData: true,
      })
      .onConflictDoNothing();

    await db.insert(productImages).values({
      businessId: prod.businessId,
      productId: prod.id,
      localAssetUrl: prod.imageUrl,
      altText: prod.name,
      isPrimary: true,
    });

    const batchQty = 10;
    const rawCost = Number((prod.unitCost * 0.65 * batchQty).toFixed(2));
    const labourCost = Number((prod.unitCost * 0.23 * batchQty).toFixed(2));
    const packagingCost = Number((prod.unitCost * 0.06 * batchQty).toFixed(2));
    const transportCost = Number((prod.unitCost * 0.04 * batchQty).toFixed(2));
    const otherCost = Number((prod.unitCost * 0.02 * batchQty).toFixed(2));
    const totalBatch = Number((rawCost + labourCost + packagingCost + transportCost + otherCost).toFixed(2));

    await db.insert(costRecords).values({
      businessId: prod.businessId,
      productId: prod.id,
      batchQuantity: batchQty,
      rawMaterialCost: String(rawCost),
      labourCost: String(labourCost),
      packagingCost: String(packagingCost),
      transportationCost: String(transportCost),
      otherExpenses: String(otherCost),
      totalBatchCost: String(totalBatch),
      unitCost: String(prod.unitCost),
      currency: 'INR',
      notes: 'Seeded sample batch cost record',
    });
  }

  for (const rec of DEMO_RECOMMENDATIONS) {
    await db
      .insert(pricingRecommendations)
      .values({
        id: '88888888-8888-4888-8888-888888888801',
        businessId: DEMO_BUSINESS.id,
        productId: rec.productId,
        method: rec.method,
        targetMarginPercent: String(rec.targetMarginPercent),
        unitCost: String(rec.unitCost),
        suggestedSellingPrice: String(rec.suggestedSellingPrice),
        expectedProfitPerUnit: String(rec.expectedProfitPerUnit),
        effectiveMarginPercent: String(rec.effectiveMarginPercent),
        triggerReason: rec.triggerReason,
        status: rec.status,
      })
      .onConflictDoNothing();
  }

  for (const sale of DEMO_SALES) {
    await db.insert(salesRecords).values({
      businessId: DEMO_BUSINESS.id,
      productId: sale.productId,
      quantitySold: sale.quantitySold,
      unitSellingPrice: String(sale.unitSellingPrice),
      totalRevenue: String(sale.totalRevenue),
      estimatedCost: String(sale.estimatedCost),
      estimatedProfit: String(sale.estimatedProfit),
      channel: sale.channel,
      saleDate: new Date(sale.saleDate),
      isSampleData: true,
    });
  }

  for (const mkt of DEMO_MARKETING) {
    await db.insert(marketingContents).values({
      businessId: DEMO_BUSINESS.id,
      productId: mkt.productId,
      channel: mkt.channel,
      language: mkt.language,
      tone: mkt.tone,
      length: mkt.length,
      title: mkt.title,
      content: mkt.content,
      confirmedFactsOnly: true,
      isSaved: true,
      isSampleData: true,
    });
  }

  const catalogueId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  await db
    .insert(catalogues)
    .values({
      id: catalogueId,
      businessId: DEMO_BUSINESS.id,
      title: 'Madurai Heritage Collection 2026 (Sample)',
      subtitle: 'Hand-cast brass lamps, Sungudi cotton sarees, and Vilachery terracotta',
      slug: 'madurai-handcraft-sample-2026',
      styleVariant: 'brutalist_grid',
      isPublic: false,
      includeContactInfo: true,
      includeBusinessAddress: false,
      isSampleData: true,
    })
    .onConflictDoNothing();

  for (let i = 0; i < DEMO_PRODUCTS.length; i++) {
    await db
      .insert(catalogueProducts)
      .values({
        businessId: DEMO_BUSINESS.id,
        catalogueId,
        productId: DEMO_PRODUCTS[i].id,
        sortOrder: i,
      })
      .onConflictDoNothing();
  }

  await db.insert(notifications).values([
    {
      businessId: DEMO_BUSINESS.id,
      type: 'low_stock',
      title: 'Low stock: Solid Brass Ingot (Grade A)',
      message: 'Available 14.5 kg is below minimum threshold of 20 kg.',
      actionUrl: '/inventory',
    },
    {
      businessId: DEMO_BUSINESS.id,
      type: 'price_alert',
      title: 'Supplier price increase affects Brass Kuthuvilakku',
      message: 'Kumbakonam Brass Foundry increased ingot price by +8.6%. Review suggested selling price ₹1,454.',
      actionUrl: '/pricing-engine',
    },
  ]);

  console.log('Seed completed cleanly.');
  await closeDb();
}

seed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
