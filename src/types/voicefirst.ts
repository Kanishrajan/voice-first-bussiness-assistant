export type LanguageCode = 'ta-en' | 'ta' | 'en' | 'hi-en' | 'hi' | 'te' | 'ml' | 'kn';

export interface IntegrationHealth {
  ok: boolean;
  integrations: {
    supabaseBrowser: boolean;
    supabaseServer: boolean;
    database: boolean;
    geminiAi: boolean;
    mapsProvider: boolean;
  };
  missingEnvVars: string[];
}

export interface ProductImageItem {
  id?: string;
  storageBucket?: string;
  storagePath?: string | null;
  localAssetUrl?: string | null;
  altText?: string | null;
  isPrimary?: boolean;
}

export interface ProductItem {
  id: string;
  businessId: string;
  name: string;
  sku?: string | null;
  category: string;
  description?: string | null;
  productionMethod?: string | null;
  craftsmanshipNotes?: string | null;
  materialsSummary?: string | null;
  unitCost: number;
  sellingPrice: number;
  stockQuantity: number;
  estimatedProductionHours?: number | null;
  primarySupplierId?: string | null;
  status: 'draft' | 'active' | 'archived' | 'needs_price_review';
  createdViaVoice?: boolean;
  isSampleData?: boolean;
  imageUrl?: string;
  images?: ProductImageItem[];
  updatedAt?: string;
}

export interface SupplierMaterialItem {
  id: string;
  materialName: string;
  unit: string;
  previousPrice: number | null;
  currentPrice: number;
  lastUpdatedAt: string;
}

export interface SupplierItem {
  id: string;
  businessId: string;
  name: string;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  city?: string | null;
  state?: string | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  notes?: string | null;
  isSampleData?: boolean;
  materials: SupplierMaterialItem[];
}

export interface InventoryItem {
  id: string;
  businessId: string;
  materialName: string;
  unit: string;
  quantityAvailable: number;
  minimumStockLevel: number;
  purchasePrice: number;
  supplierId?: string | null;
  supplierName?: string;
  lastUpdatedAt: string;
  isSampleData?: boolean;
}

export interface PricingRecommendationItem {
  id: string;
  productId: string;
  productName?: string;
  method: string;
  markupPercent?: number | null;
  targetMarginPercent?: number | null;
  unitCost: number;
  suggestedSellingPrice: number;
  expectedProfitPerUnit: number;
  effectiveMarginPercent: number;
  triggerReason?: string | null;
  status: 'pending_approval' | 'approved' | 'dismissed';
}

export interface SalesRecordItem {
  id: string;
  productId?: string | null;
  productName?: string;
  quantitySold: number;
  unitSellingPrice: number;
  totalRevenue: number;
  estimatedCost: number;
  estimatedProfit: number;
  channel: string;
  saleDate: string;
}

export interface BusinessProfile {
  id: string;
  ownerId: string;
  name: string;
  businessType: string;
  category: string;
  description?: string | null;
  city?: string | null;
  state?: string | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  locationConsent: boolean;
  phone?: string | null;
  email?: string | null;
  currency: string;
  preferredLanguage: string;
  isSampleData?: boolean;
}

export interface MarketingItem {
  id: string;
  productId?: string | null;
  channel: string;
  language: string;
  tone: string;
  length: string;
  title: string;
  content: string;
}

export interface CatalogueItem {
  id: string;
  title: string;
  subtitle?: string | null;
  slug: string;
  styleVariant: 'brutalist_grid' | 'artisan_editorial' | 'compact_wholesale';
  isPublic: boolean;
  includeContactInfo: boolean;
  includeBusinessAddress: boolean;
  viewCount: number;
  productIds: string[];
  isSampleData?: boolean;
}

export interface WorkspacePayload {
  isSampleData: boolean;
  notice?: string;
  business: BusinessProfile | null;
  role?: string;
  products: ProductItem[];
  suppliers: SupplierItem[];
  priceHistory?: Array<{
    id: string;
    supplierMaterialId: string;
    oldPrice: number;
    newPrice: number;
    percentageChange: number;
    reason?: string;
    recordedAt: string;
  }>;
  inventory: InventoryItem[];
  costRecords?: Array<{
    id: string;
    productId: string;
    batchQuantity: number;
    rawMaterialCost: number;
    labourCost: number;
    packagingCost: number;
    transportationCost: number;
    otherExpenses: number;
    totalBatchCost: number;
    unitCost: number;
    createdAt: string;
  }>;
  recommendations: PricingRecommendationItem[];
  sales: SalesRecordItem[];
  notifications?: Array<{
    id: string;
    type: string;
    title: string;
    message: string;
    isRead: boolean;
    actionUrl?: string | null;
    createdAt: string;
  }>;
  conversations?: Array<{
    id: string;
    title: string;
    language: string;
    workflowStep: string;
    messages: Array<{
      id: string;
      role: 'user' | 'assistant' | 'system';
      content: string;
      needsNumericConfirmation: boolean;
      interpretedAmountInr?: string | null;
      createdAt: string;
    }>;
  }>;
  voiceTranscripts?: Array<{
    id: string;
    language: string;
    rawTranscript: string;
    createdAt: string;
  }>;
  marketing: MarketingItem[];
  catalogues?: CatalogueItem[];
}
