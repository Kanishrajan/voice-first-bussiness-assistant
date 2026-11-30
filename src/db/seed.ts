import 'dotenv/config';
import { eq, sql } from 'drizzle-orm';
import { getDb, closeDb } from './index.ts';
import {
  aiGenerations,
  businesses,
  businessMembers,
  businessSettings,
  catalogueItems,
  catalogues,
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

async function resolveOwnerId(db: ReturnType<typeof getDb>): Promise<string | null> {
  const requestedOwnerId = (process.argv[2] || process.env.SEED_USER_ID || DEMO_OWNER_ID).trim();

  // Check if requestedOwnerId exists in auth.users
  const authRows = await db.execute<{ id: string }>(sql`
    SELECT id FROM auth.users WHERE id = ${requestedOwnerId}::uuid LIMIT 1
  `);
  const foundAuth = Array.isArray(authRows)
    ? authRows[0]
    : (authRows as { rows?: Array<{ id: string }> }).rows?.[0];

  if (foundAuth?.id) {
    return foundAuth.id;
  }

  // Fallback to first existing user in auth.users if no explicit ID was requested
  if (!process.argv[2] && !process.env.SEED_USER_ID) {
    const anyAuth = await db.execute<{ id: string }>(sql`
      SELECT id FROM auth.users ORDER BY created_at ASC LIMIT 1
    `);
    const firstUser = Array.isArray(anyAuth)
      ? anyAuth[0]
      : (anyAuth as { rows?: Array<{ id: string }> }).rows?.[0];
    if (firstUser?.id) {
      return firstUser.id;
    }
  }

  return null;
}

async function seed() {
  const db = getDb();
  console.log('Checking Supabase auth.users for seed owner...');

  const ownerId = await resolveOwnerId(db);
  if (!ownerId) {
    console.log(
      'Skipping seed: profiles.id references auth.users(id). Register a user via Supabase Auth or pass SEED_USER_ID=<auth-user-uuid> to seed sample business data.',
    );
    await closeDb();
    return;
  }

  console.log('Seeding VoiceFirst demonstration business: Madurai Handcraft Works...');

  await db
    .insert(profiles)
    .values({
      id: ownerId,
      email: 'demo-artisan@maduraihandcraft.example',
      fullName: 'Meenakshi Sundaram (Sample)',
      preferredLanguage: 'ta-en',
      onboardingCompleted: true,
      voiceConsentGiven: true,
      voiceConsentAt: new Date(),
    })
    .onConflictDoNothing({ target: profiles.id });

  await db
    .insert(businesses)
    .values({
      id: DEMO_BUSINESS.id,
      ownerId,
      businessName: DEMO_BUSINESS.name,
      businessType: DEMO_BUSINESS.businessType,
      description: DEMO_BUSINESS.description,
      city: DEMO_BUSINESS.city,
      state: DEMO_BUSINESS.state,
      addressLine: DEMO_BUSINESS.address,
      phone: DEMO_BUSINESS.phone,
      email: DEMO_BUSINESS.email,
      country: 'India',
    })
    .onConflictDoNothing();

  await db
    .insert(businessSettings)
    .values({
      businessId: DEMO_BUSINESS.id,
      preferredLanguage: DEMO_BUSINESS.preferredLanguage,
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      gstRegistered: false,
      notificationPreferences: {
        workspaceMeta: {
          category: DEMO_BUSINESS.category,
          locationConsent: true,
          latitude: DEMO_BUSINESS.latitude,
          longitude: DEMO_BUSINESS.longitude,
        },
      },
    })
    .onConflictDoNothing();

  await db
    .insert(businessMembers)
    .values({
      businessId: DEMO_BUSINESS.id,
      userId: ownerId,
      role: 'owner',
      invitationStatus: 'active',
    })
    .onConflictDoNothing();

  for (const sup of DEMO_SUPPLIERS) {
    await db
      .insert(suppliers)
      .values({
        id: sup.id,
        businessId: sup.businessId,
        supplierName: sup.name,
        contactPerson: sup.contactName,
        phone: sup.phone,
        email: sup.email,
        city: sup.city,
        state: sup.state,
        addressLine: sup.address,
        country: 'India',
        notes: sup.notes,
        status: 'active',
      })
      .onConflictDoNothing();

    for (const mat of sup.materials) {
      await db
        .insert(supplierProducts)
        .values({
          id: mat.id,
          supplierId: sup.id,
          materialName: mat.materialName,
          unit: mat.unit,
          unitPrice: String(mat.currentPrice),
          minimumOrderQuantity: '1',
          isAvailable: true,
        })
        .onConflictDoNothing();

      if (mat.previousPrice !== mat.currentPrice) {
        await db.insert(supplierPriceHistory).values({
          supplierProductId: mat.id,
          previousPrice: String(mat.previousPrice),
          newPrice: String(mat.currentPrice),
          changeReason: 'Sample historical foundry & loom price update',
          recordedBy: ownerId,
        });
      }
    }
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
        unit: 'piece',
        description: prod.description,
        sellingPrice: String(prod.sellingPrice),
        status: 'active',
      })
      .onConflictDoNothing();

    const [existingImg] = await db
      .select({ id: productImages.id })
      .from(productImages)
      .where(eq(productImages.productId, prod.id))
      .limit(1);

    if (!existingImg) {
      await db.insert(productImages).values({
        productId: prod.id,
        storagePath: prod.imageUrl,
        imageUrl: prod.imageUrl,
        altText: prod.name,
        isPrimary: true,
      });
    }

    if (prod.materialsSummary) {
      const sup = DEMO_SUPPLIERS.find((s) => s.id === prod.primarySupplierId);
      await db.insert(productMaterials).values({
        productId: prod.id,
        materialName: prod.materialsSummary.slice(0, 120),
        quantity: '1',
        unit: 'batch',
        costPerUnit: String(prod.unitCost),
        supplierName: sup?.name ?? null,
      });
    }

    const batchQty = 10;
    const rawCost = Number((prod.unitCost * 0.65 * batchQty).toFixed(2));
    const labourCost = Number((prod.unitCost * 0.23 * batchQty).toFixed(2));
    const packagingCost = Number((prod.unitCost * 0.06 * batchQty).toFixed(2));
    const transportCost = Number((prod.unitCost * 0.04 * batchQty).toFixed(2));
    const otherCost = Number((prod.unitCost * 0.02 * batchQty).toFixed(2));

    await db.insert(productCosts).values({
      productId: prod.id,
      materialCost: String(rawCost),
      labourCost: String(labourCost),
      electricityCost: '0',
      packagingCost: String(packagingCost),
      transportationCost: String(transportCost),
      overheadCost: '0',
      otherCost: String(otherCost),
      productionQuantity: String(batchQty),
      notes: prod.productionMethod || 'Seeded sample batch cost record',
    });

    await db
      .insert(inventory)
      .values({
        productId: prod.id,
        quantityAvailable: String(prod.stockQuantity),
        quantityReserved: '0',
        minimumStockLevel: '10',
        unit: 'piece',
        lastRestockedAt: new Date(),
      })
      .onConflictDoNothing();

    await db.insert(stockMovements).values({
      productId: prod.id,
      movementType: 'production',
      quantity: String(prod.stockQuantity),
      direction: 'in',
      unitCost: String(prod.unitCost),
      notes: 'Seeded initial stock',
      performedBy: ownerId,
    });
  }

  // Seed raw material inventory snapshot as sample stock note for reference
  for (const item of DEMO_INVENTORY) {
    if (item.quantityAvailable <= item.minimumStockLevel) {
      await db.insert(notifications).values({
        businessId: DEMO_BUSINESS.id,
        title: `Low stock: ${item.materialName}`,
        message: `Available ${item.quantityAvailable} ${item.unit} is below minimum threshold of ${item.minimumStockLevel} ${item.unit}.`,
        notificationType: 'low_stock',
        priority: 'high',
        actionUrl: '/inventory',
      });
    }
  }

  for (const rec of DEMO_RECOMMENDATIONS) {
    await db.insert(pricingRules).values({
      businessId: DEMO_BUSINESS.id,
      productId: rec.productId,
      ruleName: 'Sample Brass Lamp Margin Rule (35%)',
      pricingMethod: 'profit_margin',
      targetProfitMargin: String(rec.targetMarginPercent),
      isActive: true,
    });

    await db
      .insert(aiGenerations)
      .values({
        id: '88888888-8888-4888-8888-888888888801',
        businessId: DEMO_BUSINESS.id,
        userId: ownerId,
        generationType: 'pricing_suggestion',
        inputPrompt: rec.triggerReason,
        generatedContent: `Suggested selling price ₹${rec.suggestedSellingPrice} for ${rec.productName}`,
        aiProvider: 'voicefirst-engine',
        aiModel: 'margin-calculator-v1',
        generationStatus: 'completed',
        generatedData: {
          productId: rec.productId,
          productName: rec.productName,
          method: rec.method,
          targetMarginPercent: rec.targetMarginPercent,
          unitCost: rec.unitCost,
          suggestedSellingPrice: rec.suggestedSellingPrice,
          expectedProfitPerUnit: rec.expectedProfitPerUnit,
          effectiveMarginPercent: rec.effectiveMarginPercent,
          triggerReason: rec.triggerReason,
          approvalStatus: rec.status,
        },
      })
      .onConflictDoNothing();
  }

  for (let i = 0; i < DEMO_SALES.length; i++) {
    const sale = DEMO_SALES[i];
    const saleNumber = `VF-SAMPLE-00${i + 1}`;
    const [insertedSale] = await db
      .insert(sales)
      .values({
        businessId: DEMO_BUSINESS.id,
        saleNumber,
        saleDate: new Date(sale.saleDate),
        status: 'completed',
        paymentStatus: 'paid',
        paymentMethod: 'upi',
        subtotal: String(sale.totalRevenue),
        amountPaid: String(sale.totalRevenue),
        notes: sale.channel,
        createdBy: ownerId,
      })
      .onConflictDoNothing()
      .returning();

    if (insertedSale) {
      await db.insert(saleItems).values({
        saleId: insertedSale.id,
        productId: sale.productId,
        productName: sale.productName,
        quantity: String(sale.quantitySold),
        unit: 'piece',
        unitPrice: String(sale.unitSellingPrice),
      });
    }
  }

  for (const mkt of DEMO_MARKETING) {
    await db.insert(marketingContent).values({
      businessId: DEMO_BUSINESS.id,
      productId: mkt.productId,
      createdBy: ownerId,
      title: mkt.title,
      contentType: mkt.channel === 'whatsapp' ? 'whatsapp_message' : 'product_promotion',
      platform: mkt.channel === 'whatsapp' ? 'whatsapp' : 'website',
      content: mkt.content,
      language: mkt.language,
      status: 'ready',
      metadata: {
        uiChannel: mkt.channel,
        tone: mkt.tone,
        length: mkt.length,
        confirmedFactsOnly: true,
      },
    });
  }

  const catalogueId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  await db
    .insert(catalogues)
    .values({
      id: catalogueId,
      businessId: DEMO_BUSINESS.id,
      createdBy: ownerId,
      title: 'Madurai Heritage Collection 2026 (Sample)',
      description: 'Hand-cast brass lamps, Sungudi cotton sarees, and Vilachery terracotta',
      slug: 'madurai-handcraft-sample-2026',
      status: 'draft',
      isPublic: false,
      showPrices: true,
      showBusinessContact: true,
      themeSettings: {
        styleVariant: 'brutalist_grid',
        includeBusinessAddress: false,
      },
    })
    .onConflictDoNothing();

  for (let i = 0; i < DEMO_PRODUCTS.length; i++) {
    await db
      .insert(catalogueItems)
      .values({
        catalogueId,
        productId: DEMO_PRODUCTS[i].id,
        displayOrder: i,
        isVisible: true,
      })
      .onConflictDoNothing();
  }

  await db.insert(notifications).values({
    businessId: DEMO_BUSINESS.id,
    title: 'Supplier price increase affects Brass Kuthuvilakku',
    message:
      'Kumbakonam Brass Foundry increased ingot price by +8.6%. Review suggested selling price ₹1,454.',
    notificationType: 'supplier_price_change',
    priority: 'high',
    actionUrl: '/pricing-engine',
  });

  console.log('Seed completed cleanly.');
  await closeDb();
}

seed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
