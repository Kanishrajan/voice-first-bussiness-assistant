import { z } from 'zod';

export const profilePatchSchema = z.object({
  fullName: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(30).optional().nullable(),
  preferredLanguage: z
    .enum(['ta', 'en', 'hi', 'te', 'ml', 'kn', 'ta-en', 'hi-en'])
    .optional(),
  onboardingCompleted: z.boolean().optional(),
  voiceConsentGiven: z.boolean().optional(),
});

export const businessSchema = z.object({
  name: z.string().trim().min(2, 'Business name must be at least 2 characters').max(120),
  businessType: z.string().trim().min(2).max(80),
  category: z.string().trim().min(2).max(80),
  description: z.string().trim().max(1000).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  state: z.string().trim().max(80).optional().nullable(),
  postalCode: z.string().trim().max(20).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  locationConsent: z.boolean().optional().default(false),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email().optional().or(z.literal('')).nullable(),
  website: z.string().trim().max(200).optional().nullable(),
  gstRegistered: z.boolean().optional().default(false),
  gstNumber: z.string().trim().max(30).optional().nullable(),
  preferredLanguage: z.enum(['ta', 'en', 'hi', 'te', 'ml', 'kn', 'ta-en', 'hi-en']).default('ta-en'),
});

export const productSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required').max(140),
  sku: z.string().trim().max(50).optional().nullable(),
  category: z.string().trim().min(2).max(80).default('Handicraft'),
  unit: z.string().trim().min(1).max(30).default('piece'),
  description: z.string().trim().max(2000).optional().nullable(),
  productionMethod: z.string().trim().max(1000).optional().nullable(),
  craftsmanshipNotes: z.string().trim().max(1000).optional().nullable(),
  materialsSummary: z.string().trim().max(500).optional().nullable(),
  unitCost: z.coerce.number().min(0).max(10_000_000),
  sellingPrice: z.coerce.number().min(0).max(10_000_000),
  stockQuantity: z.coerce.number().min(0).max(1_000_000).default(0),
  minimumStockLevel: z.coerce.number().min(0).max(1_000_000).default(5),
  estimatedProductionHours: z.coerce.number().min(0).max(10000).optional().nullable(),
  primarySupplierId: z.string().uuid().optional().nullable(),
  status: z.enum(['active', 'inactive', 'archived']).default('active'),
  createdViaVoice: z.boolean().optional().default(false),
});

export const productMaterialSchema = z.object({
  materialName: z.string().trim().min(1).max(120),
  materialCategory: z.string().trim().max(80).optional().nullable(),
  quantity: z.coerce.number().gt(0).max(1_000_000).default(1),
  unit: z.string().trim().min(1).max(30).default('kg'),
  costPerUnit: z.coerce.number().min(0).max(10_000_000),
  supplierName: z.string().trim().max(140).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const supplierSchema = z.object({
  name: z.string().trim().min(2, 'Supplier name is required').max(140),
  contactName: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().min(5, 'Supplier phone number is required').max(30),
  email: z.string().trim().email().optional().or(z.literal('')).nullable(),
  supplierCategory: z.string().trim().max(80).optional().nullable(),
  gstNumber: z.string().trim().max(30).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  state: z.string().trim().max(80).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  paymentTerms: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  initialMaterial: z
    .object({
      materialName: z.string().trim().min(1).max(120),
      unit: z.string().trim().min(1).max(30).default('kg'),
      currentPrice: z.coerce.number().min(0).max(10_000_000),
    })
    .optional(),
});

export const supplierMaterialAddSchema = z.object({
  supplierId: z.string().uuid(),
  materialName: z.string().trim().min(1).max(120),
  materialCategory: z.string().trim().max(80).optional().nullable(),
  unit: z.string().trim().min(1).max(30).default('kg'),
  unitPrice: z.coerce.number().min(0).max(10_000_000),
  minimumOrderQuantity: z.coerce.number().gt(0).max(1_000_000).default(1),
});

export const supplierPriceUpdateSchema = z.object({
  supplierMaterialId: z.string().uuid(),
  newPrice: z.coerce.number().min(0).max(10_000_000),
  reason: z.string().trim().max(300).optional(),
});

export const inventorySchema = z.object({
  productId: z.string().uuid().optional(),
  materialName: z.string().trim().min(2).max(120).optional(),
  unit: z.string().trim().min(1).max(30).default('piece'),
  quantityAvailable: z.coerce.number().min(0).max(1_000_000),
  minimumStockLevel: z.coerce.number().min(0).max(1_000_000).default(5),
  purchasePrice: z.coerce.number().min(0).max(10_000_000).default(0),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const inventoryPatchSchema = z.object({
  quantityAvailable: z.coerce.number().min(0).max(1_000_000),
  minimumStockLevel: z.coerce.number().min(0).max(1_000_000).optional(),
  movementType: z
    .enum(['purchase', 'sale', 'return', 'adjustment', 'damage', 'production', 'transfer'])
    .default('adjustment'),
  notes: z.string().trim().max(500).optional(),
});

export const costCalculationSchema = z.object({
  productId: z.string().uuid(),
  batchQuantity: z.coerce.number().int().min(1).max(1_000_000),
  rawMaterialCost: z.coerce.number().min(0).max(100_000_000),
  labourCost: z.coerce.number().min(0).max(100_000_000),
  electricityCost: z.coerce.number().min(0).max(100_000_000).optional().default(0),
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

export const saleSchema = z.object({
  productId: z.string().uuid(),
  quantitySold: z.coerce.number().int().min(1).max(1_000_000),
  channel: z.string().trim().max(100).default('Direct Workshop'),
  paymentMethod: z
    .enum(['cash', 'upi', 'card', 'bank_transfer', 'cheque', 'credit', 'other'])
    .optional()
    .default('cash'),
  customerName: z.string().trim().max(120).optional().nullable(),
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
  tone: z
    .enum(['warm_artisan', 'direct_wholesale', 'festive_craft', 'minimal_modern'])
    .default('warm_artisan'),
  length: z.enum(['short', 'medium', 'detailed']).default('medium'),
});

export const marketingPatchSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  content: z.string().trim().min(1).max(5000).optional(),
  status: z.enum(['draft', 'ready', 'scheduled', 'published', 'archived']).optional(),
});

export const catalogueSchema = z.object({
  title: z.string().trim().min(2).max(140),
  subtitle: z.string().trim().max(240).optional().nullable(),
  styleVariant: z
    .enum(['brutalist_grid', 'artisan_editorial', 'compact_wholesale'])
    .default('brutalist_grid'),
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
