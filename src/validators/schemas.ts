import { z } from 'zod';

export const businessSchema = z.object({
  name: z.string().trim().min(2, 'Business name must be at least 2 characters').max(120),
  businessType: z.string().trim().min(2).max(80),
  category: z.string().trim().min(2).max(80),
  description: z.string().trim().max(1000).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  state: z.string().trim().max(80).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  locationConsent: z.boolean().optional().default(false),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email().optional().or(z.literal('')).nullable(),
  preferredLanguage: z.enum(['ta', 'en', 'hi', 'te', 'ml', 'kn', 'ta-en', 'hi-en']).default('ta-en'),
});

export const productSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required').max(140),
  sku: z.string().trim().max(50).optional().nullable(),
  category: z.string().trim().min(2).max(80).default('Handicraft'),
  description: z.string().trim().max(2000).optional().nullable(),
  productionMethod: z.string().trim().max(1000).optional().nullable(),
  craftsmanshipNotes: z.string().trim().max(1000).optional().nullable(),
  materialsSummary: z.string().trim().max(500).optional().nullable(),
  unitCost: z.coerce.number().min(0).max(10_000_000),
  sellingPrice: z.coerce.number().min(0).max(10_000_000),
  stockQuantity: z.coerce.number().int().min(0).max(1_000_000).default(0),
  estimatedProductionHours: z.coerce.number().min(0).max(10000).optional().nullable(),
  primarySupplierId: z.string().uuid().optional().nullable(),
  status: z.enum(['draft', 'active', 'archived', 'needs_price_review']).default('active'),
  createdViaVoice: z.boolean().optional().default(false),
});

export const supplierSchema = z.object({
  name: z.string().trim().min(2, 'Supplier name is required').max(140),
  contactName: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email().optional().or(z.literal('')).nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  state: z.string().trim().max(80).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  initialMaterial: z
    .object({
      materialName: z.string().trim().min(1).max(120),
      unit: z.string().trim().min(1).max(30).default('kg'),
      currentPrice: z.coerce.number().min(0).max(10_000_000),
    })
    .optional(),
});

export const supplierPriceUpdateSchema = z.object({
  supplierMaterialId: z.string().uuid(),
  newPrice: z.coerce.number().min(0).max(10_000_000),
  reason: z.string().trim().max(300).optional(),
});

export const inventorySchema = z.object({
  materialName: z.string().trim().min(2).max(120),
  unit: z.string().trim().min(1).max(30).default('kg'),
  quantityAvailable: z.coerce.number().min(0).max(1_000_000),
  minimumStockLevel: z.coerce.number().min(0).max(1_000_000),
  purchasePrice: z.coerce.number().min(0).max(10_000_000),
  supplierId: z.string().uuid().optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const costCalculationSchema = z.object({
  productId: z.string().uuid(),
  batchQuantity: z.coerce.number().int().min(1).max(1_000_000),
  rawMaterialCost: z.coerce.number().min(0).max(100_000_000),
  labourCost: z.coerce.number().min(0).max(100_000_000),
  packagingCost: z.coerce.number().min(0).max(100_000_000),
  transportationCost: z.coerce.number().min(0).max(100_000_000),
  otherExpenses: z.coerce.number().min(0).max(100_000_000),
  method: z.enum(['markup', 'target_margin']).default('markup'),
  markupPercent: z.coerce.number().min(0).max(1000).optional(),
  targetMarginPercent: z.coerce.number().min(0).max(94.9).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const approvePricingSchema = z.object({
  recommendationId: z.string().uuid(),
  approvedSellingPrice: z.coerce.number().min(0.01).max(10_000_000),
  confirmedByUser: z.literal(true),
});

export const marketingGenerateSchema = z.object({
  productId: z.string().uuid().optional(),
  productSnapshot: z
    .object({
      name: z.string().min(1),
      category: z.string().optional(),
      materialsSummary: z.string().optional(),
      productionMethod: z.string().optional(),
      craftsmanshipNotes: z.string().optional(),
      sellingPrice: z.coerce.number().min(0),
      description: z.string().optional(),
    })
    .optional(),
  channel: z.enum(['whatsapp', 'instagram', 'description', 'ad_short', 'usp', 'social_post']),
  language: z.enum(['ta', 'en', 'hi', 'te', 'ml', 'kn', 'ta-en', 'hi-en']).default('en'),
  tone: z.enum(['warm_artisan', 'direct_wholesale', 'festive_craft', 'minimal_modern']).default('warm_artisan'),
  length: z.enum(['short', 'medium', 'detailed']).default('medium'),
});

export const catalogueSchema = z.object({
  title: z.string().trim().min(2).max(140),
  subtitle: z.string().trim().max(240).optional().nullable(),
  styleVariant: z.enum(['brutalist_grid', 'artisan_editorial', 'compact_wholesale']).default('brutalist_grid'),
  isPublic: z.boolean().default(false),
  includeContactInfo: z.boolean().default(true),
  includeBusinessAddress: z.boolean().default(false),
  productIds: z.array(z.string().uuid()).min(1, 'Select at least one product'),
});

export const assistantTurnSchema = z.object({
  conversationId: z.string().uuid().optional(),
  message: z.string().trim().min(1).max(4000),
  language: z.enum(['ta', 'en', 'hi', 'te', 'ml', 'kn', 'ta-en', 'hi-en']).default('ta-en'),
  workflowStep: z.enum(['business', 'product', 'cost', 'intelligence', 'confirm']).default('business'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string(),
      }),
    )
    .max(30)
    .optional(),
  voiceConsentGranted: z.boolean().optional().default(true),
});
