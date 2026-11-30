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
  databaseDiagnostic?: {
    tableExists: boolean;
    missingColumns: string[];
    errorCode?: string;
    errorMessage?: string;
  };
}

export interface ProductImageItem {
  id?: string;
  storageBucket?: string;
  storagePath?: string | null;
  signedUrl?: string | null;
  localAssetUrl?: string | null;
  altText?: string | null;
  isPrimary?: boolean;
}

export interface ProductMaterialItem {
  id: string;
  productId: string;
  materialName: string;
  materialCategory?: string | null;
  quantity: number;
  unit: string;
  costPerUnit: number;
  totalCost: number;
  supplierName?: string | null;
  notes?: string | null;
}

export interface ProductItem {
  id: string;
  businessId: string;
  name: string;
  sku?: string | null;
  category: string;
  unit?: string;
  description?: string | null;
  productionMethod?: string | null;
  craftsmanshipNotes?: string | null;
  materialsSummary?: string | null;
  unitCost: number;
  sellingPrice: number;
  stockQuantity: number;
  minimumStockLevel?: number;
  estimatedProductionHours?: number | null;
  primarySupplierId?: string | null;
  status: 'active' | 'inactive' | 'archived';
  needsPriceReview?: boolean;
  createdViaVoice?: boolean;
  isSampleData?: boolean;
  imageUrl?: string;
  images?: ProductImageItem[];
  materials?: ProductMaterialItem[];
  updatedAt?: string;
}

export interface SupplierMaterialItem {
  id: string;
  materialName: string;
  materialCategory?: string | null;
  unit: string;
  previousPrice: number | null;
  currentPrice: number;
  minimumOrderQuantity?: number;
  availableQuantity?: number | null;
  leadTimeDays?: number | null;
  isAvailable?: boolean;
  lastUpdatedAt: string;
}

export interface SupplierItem {
  id: string;
  businessId: string;
  name: string;
  contactName?: string | null;
  phone: string;
  email?: string | null;
  city?: string | null;
  state?: string | null;
  address?: string | null;
  gstNumber?: string | null;
  paymentTerms?: string | null;
  status?: 'active' | 'inactive' | 'blocked';
  latitude?: number | null;
  longitude?: number | null;
  notes?: string | null;
  isSampleData?: boolean;
  materials: SupplierMaterialItem[];
}

export interface InventoryItem {
  id: string;
  businessId: string;
  productId?: string;
  materialName: string;
  unit: string;
  quantityAvailable: number;
  quantityReserved?: number;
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
  saleNumber?: string;
  productId?: string | null;
  productName?: string;
  quantitySold: number;
  unitSellingPrice: number;
  totalRevenue: number;
  estimatedCost: number;
  estimatedProfit: number;
  channel: string;
  paymentStatus?: string;
  saleDate: string;
}

export interface ExpenseItem {
  id: string;
  category: string;
  title: string;
  amount: number;
  expenseDate: string;
  vendorName?: string | null;
  paymentStatus: string;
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
  postalCode?: string | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  locationConsent: boolean;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  gstRegistered?: boolean;
  gstNumber?: string | null;
  currency: string;
  preferredLanguage: string;
  isSampleData?: boolean;
}

export interface MarketingItem {
  id: string;
  productId?: string | null;
  channel: string;
  platform?: string | null;
  language: string;
  tone: string;
  length: string;
  title: string;
  content: string;
  status?: string;
  createdAt?: string;
}

export interface CatalogueItem {
  id: string;
  title: string;
  subtitle?: string | null;
  slug: string;
  styleVariant: 'brutalist_grid' | 'artisan_editorial' | 'compact_wholesale';
  status?: 'draft' | 'published' | 'archived';
  isPublic: boolean;
  includeContactInfo: boolean;
  includeBusinessAddress: boolean;
  viewCount: number;
  productIds: string[];
  isSampleData?: boolean;
}

export interface StorageDocumentItem {
  name: string;
  storagePath: string;
  signedUrl?: string;
  sizeBytes?: number;
  mimeType?: string;
  createdAt?: string;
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
    electricityCost?: number;
    packagingCost: number;
    transportationCost: number;
    otherExpenses: number;
    totalBatchCost: number;
    unitCost: number;
    createdAt: string;
  }>;
  recommendations: PricingRecommendationItem[];
  sales: SalesRecordItem[];
  expenses?: ExpenseItem[];
  notifications?: Array<{
    id: string;
    type: string;
    priority?: string;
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
    extractedDraft?: Record<string, unknown> | null;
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
