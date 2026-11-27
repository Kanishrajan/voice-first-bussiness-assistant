import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  numeric,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

// 1. User Profiles (linked to auth.users.id in Supabase)
export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey(),
  email: text('email').notNull(),
  fullName: text('full_name'),
  phone: text('phone'),
  preferredLanguage: text('preferred_language').notNull().default('en'),
  avatarUrl: text('avatar_url'),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  voiceConsentGiven: boolean('voice_consent_given').notNull().default(false),
  voiceConsentAt: timestamp('voice_consent_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 2. Businesses
export const businesses = pgTable(
  'businesses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    businessType: text('business_type').notNull().default('Artisan Workshop'),
    category: text('category').notNull().default('Handmade products'),
    description: text('description'),
    city: text('city'),
    state: text('state').default('Tamil Nadu'),
    address: text('address'),
    latitude: numeric('latitude', { precision: 10, scale: 6 }),
    longitude: numeric('longitude', { precision: 10, scale: 6 }),
    locationConsent: boolean('location_consent').notNull().default(false),
    phone: text('phone'),
    email: text('email'),
    logoPath: text('logo_path'),
    currency: text('currency').notNull().default('INR'),
    preferredLanguage: text('preferred_language').notNull().default('ta-en'),
    isSampleData: boolean('is_sample_data').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('businesses_owner_idx').on(table.ownerId)],
);

// 3. Business Members (RBAC: owner | manager | staff | administrator)
export const businessMembers = pgTable(
  'business_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('owner'), // owner | manager | staff | administrator
    invitedBy: uuid('invited_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('business_members_unique_idx').on(table.businessId, table.userId),
    index('business_members_user_idx').on(table.userId),
  ],
);

// 4. Suppliers
export const suppliers = pgTable(
  'suppliers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    contactName: text('contact_name'),
    phone: text('phone'),
    email: text('email'),
    city: text('city'),
    state: text('state'),
    address: text('address'),
    latitude: numeric('latitude', { precision: 10, scale: 6 }),
    longitude: numeric('longitude', { precision: 10, scale: 6 }),
    notes: text('notes'),
    isSampleData: boolean('is_sample_data').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('suppliers_business_idx').on(table.businessId)],
);

// 5. Inventory (Raw Materials)
export const inventory = pgTable(
  'inventory',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    materialName: text('material_name').notNull(),
    unit: text('unit').notNull().default('kg'),
    quantityAvailable: numeric('quantity_available', { precision: 12, scale: 3 }).notNull().default('0'),
    minimumStockLevel: numeric('minimum_stock_level', { precision: 12, scale: 3 }).notNull().default('5'),
    purchasePrice: numeric('purchase_price', { precision: 12, scale: 2 }).notNull().default('0'),
    currency: text('currency').notNull().default('INR'),
    supplierId: uuid('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    notes: text('notes'),
    isSampleData: boolean('is_sample_data').notNull().default(false),
    lastUpdatedAt: timestamp('last_updated_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('inventory_business_idx').on(table.businessId)],
);

// 6. Supplier Materials (Tracks current & previous price per supplier-material pair)
export const supplierMaterials = pgTable(
  'supplier_materials',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    supplierId: uuid('supplier_id')
      .notNull()
      .references(() => suppliers.id, { onDelete: 'cascade' }),
    inventoryId: uuid('inventory_id').references(() => inventory.id, { onDelete: 'set null' }),
    materialName: text('material_name').notNull(),
    unit: text('unit').notNull().default('kg'),
    previousPrice: numeric('previous_price', { precision: 12, scale: 2 }),
    currentPrice: numeric('current_price', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    notes: text('notes'),
    lastUpdatedAt: timestamp('last_updated_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('supplier_materials_business_idx').on(table.businessId),
    index('supplier_materials_supplier_idx').on(table.supplierId),
  ],
);

// 7. Material Price History
export const materialPrices = pgTable(
  'material_prices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    supplierMaterialId: uuid('supplier_material_id')
      .notNull()
      .references(() => supplierMaterials.id, { onDelete: 'cascade' }),
    oldPrice: numeric('old_price', { precision: 12, scale: 2 }).notNull(),
    newPrice: numeric('new_price', { precision: 12, scale: 2 }).notNull(),
    percentageChange: numeric('percentage_change', { precision: 8, scale: 2 }).notNull(),
    recordedBy: uuid('recorded_by'),
    reason: text('reason'),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('material_prices_business_idx').on(table.businessId)],
);

// 8. Products
export const products = pgTable(
  'products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    sku: text('sku'),
    category: text('category').notNull().default('Handicraft'),
    description: text('description'),
    productionMethod: text('production_method'),
    craftsmanshipNotes: text('craftsmanship_notes'),
    materialsSummary: text('materials_summary'),
    unitCost: numeric('unit_cost', { precision: 12, scale: 2 }).notNull().default('0'),
    sellingPrice: numeric('selling_price', { precision: 12, scale: 2 }).notNull().default('0'),
    stockQuantity: integer('stock_quantity').notNull().default(0),
    estimatedProductionHours: numeric('estimated_production_hours', { precision: 8, scale: 2 }),
    primarySupplierId: uuid('primary_supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    status: text('status').notNull().default('active'), // draft | active | archived | needs_price_review
    createdViaVoice: boolean('created_via_voice').notNull().default(false),
    isSampleData: boolean('is_sample_data').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('products_business_idx').on(table.businessId),
    index('products_category_idx').on(table.businessId, table.category),
  ],
);

// 9. Product Images (Private Supabase Storage metadata)
export const productImages = pgTable(
  'product_images',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    storageBucket: text('storage_bucket').notNull().default('product-images'),
    storagePath: text('storage_path'),
    localAssetUrl: text('local_asset_url'),
    altText: text('alt_text'),
    isPrimary: boolean('is_primary').notNull().default(false),
    mimeType: text('mime_type'),
    sizeBytes: integer('size_bytes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('product_images_product_idx').on(table.productId)],
);

// 10. Product Materials (Bill of Materials link)
export const productMaterials = pgTable(
  'product_materials',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    inventoryId: uuid('inventory_id').references(() => inventory.id, { onDelete: 'set null' }),
    materialName: text('material_name').notNull(),
    quantityPerBatch: numeric('quantity_per_batch', { precision: 12, scale: 3 }).notNull().default('1'),
    unit: text('unit').notNull().default('kg'),
    unitCost: numeric('unit_cost', { precision: 12, scale: 2 }).notNull().default('0'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('product_materials_product_idx').on(table.productId)],
);

// 11. Cost Records
export const costRecords = pgTable(
  'cost_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    batchQuantity: integer('batch_quantity').notNull().default(1),
    rawMaterialCost: numeric('raw_material_cost', { precision: 12, scale: 2 }).notNull().default('0'),
    labourCost: numeric('labour_cost', { precision: 12, scale: 2 }).notNull().default('0'),
    packagingCost: numeric('packaging_cost', { precision: 12, scale: 2 }).notNull().default('0'),
    transportationCost: numeric('transportation_cost', { precision: 12, scale: 2 }).notNull().default('0'),
    otherExpenses: numeric('other_expenses', { precision: 12, scale: 2 }).notNull().default('0'),
    totalBatchCost: numeric('total_batch_cost', { precision: 12, scale: 2 }).notNull().default('0'),
    unitCost: numeric('unit_cost', { precision: 12, scale: 2 }).notNull().default('0'),
    currency: text('currency').notNull().default('INR'),
    notes: text('notes'),
    createdBy: uuid('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('cost_records_business_idx').on(table.businessId),
    index('cost_records_product_idx').on(table.productId),
  ],
);

// 12. Pricing Recommendations
export const pricingRecommendations = pgTable(
  'pricing_recommendations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    costRecordId: uuid('cost_record_id').references(() => costRecords.id, { onDelete: 'set null' }),
    method: text('method').notNull().default('markup'), // markup | target_margin
    markupPercent: numeric('markup_percent', { precision: 6, scale: 2 }),
    targetMarginPercent: numeric('target_margin_percent', { precision: 6, scale: 2 }),
    unitCost: numeric('unit_cost', { precision: 12, scale: 2 }).notNull(),
    suggestedSellingPrice: numeric('suggested_selling_price', { precision: 12, scale: 2 }).notNull(),
    expectedProfitPerUnit: numeric('expected_profit_per_unit', { precision: 12, scale: 2 }).notNull(),
    effectiveMarginPercent: numeric('effective_margin_percent', { precision: 6, scale: 2 }).notNull(),
    triggerReason: text('trigger_reason'),
    status: text('status').notNull().default('pending_approval'), // pending_approval | approved | dismissed
    approvedBy: uuid('approved_by'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('pricing_recommendations_business_idx').on(table.businessId)],
);

// 13. Sales Records
export const salesRecords = pgTable(
  'sales_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    quantitySold: integer('quantity_sold').notNull().default(1),
    unitSellingPrice: numeric('unit_selling_price', { precision: 12, scale: 2 }).notNull(),
    totalRevenue: numeric('total_revenue', { precision: 12, scale: 2 }).notNull(),
    estimatedCost: numeric('estimated_cost', { precision: 12, scale: 2 }).notNull(),
    estimatedProfit: numeric('estimated_profit', { precision: 12, scale: 2 }).notNull(),
    channel: text('channel').notNull().default('Direct Workshop'),
    saleDate: timestamp('sale_date', { withTimezone: true }).notNull().defaultNow(),
    isSampleData: boolean('is_sample_data').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('sales_records_business_idx').on(table.businessId),
    index('sales_records_date_idx').on(table.businessId, table.saleDate),
  ],
);

// 14. Conversations
export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    title: text('title').notNull().default('Voice Business Session'),
    language: text('language').notNull().default('ta-en'),
    mode: text('mode').notNull().default('voice'), // voice | text
    workflowStep: text('workflow_step').notNull().default('business'), // business | product | cost | intelligence | confirm
    extractedDraftJson: jsonb('extracted_draft_json'),
    status: text('status').notNull().default('active'), // active | completed | archived
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('conversations_business_idx').on(table.businessId)],
);

// 15. Conversation Messages
export const conversationMessages = pgTable(
  'conversation_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    role: text('role').notNull(), // user | assistant | system
    content: text('content').notNull(),
    language: text('language').notNull().default('ta-en'),
    needsNumericConfirmation: boolean('needs_numeric_confirmation').notNull().default(false),
    interpretedAmountInr: numeric('interpreted_amount_inr', { precision: 12, scale: 2 }),
    amountConfirmed: boolean('amount_confirmed').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('conversation_messages_conv_idx').on(table.conversationId)],
);

// 16. Voice Transcripts (Deletable for privacy compliance)
export const voiceTranscripts = pgTable(
  'voice_transcripts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    language: text('language').notNull().default('ta-en'),
    rawTranscript: text('raw_transcript').notNull(),
    editedTranscript: text('edited_transcript'),
    confidence: numeric('confidence', { precision: 4, scale: 3 }),
    consentGranted: boolean('consent_granted').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('voice_transcripts_business_idx').on(table.businessId)],
);

// 17. Marketing Contents
export const marketingContents = pgTable(
  'marketing_contents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    channel: text('channel').notNull().default('whatsapp'), // whatsapp | instagram | description | ad_short | usp | social_post
    language: text('language').notNull().default('en'),
    tone: text('tone').notNull().default('warm_artisan'),
    length: text('length').notNull().default('medium'),
    title: text('title').notNull(),
    content: text('content').notNull(),
    confirmedFactsOnly: boolean('confirmed_facts_only').notNull().default(true),
    isSaved: boolean('is_saved').notNull().default(true),
    isSampleData: boolean('is_sample_data').notNull().default(false),
    createdBy: uuid('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('marketing_contents_business_idx').on(table.businessId)],
);

// 18. Digital Catalogues
export const catalogues = pgTable(
  'catalogues',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    subtitle: text('subtitle'),
    slug: text('slug').notNull(),
    styleVariant: text('style_variant').notNull().default('brutalist_grid'), // brutalist_grid | artisan_editorial | compact_wholesale
    isPublic: boolean('is_public').notNull().default(false),
    includeContactInfo: boolean('include_contact_info').notNull().default(true),
    includeBusinessAddress: boolean('include_business_address').notNull().default(false),
    pdfStoragePath: text('pdf_storage_path'),
    viewCount: integer('view_count').notNull().default(0),
    isSampleData: boolean('is_sample_data').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('catalogues_slug_idx').on(table.slug),
    index('catalogues_business_idx').on(table.businessId),
  ],
);

// 19. Catalogue Products
export const catalogueProducts = pgTable(
  'catalogue_products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    catalogueId: uuid('catalogue_id')
      .notNull()
      .references(() => catalogues.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
    customBadge: text('custom_badge'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('catalogue_products_unique_idx').on(table.catalogueId, table.productId),
  ],
);

// 20. Notifications
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => profiles.id, { onDelete: 'set null' }),
    type: text('type').notNull().default('system'), // low_stock | price_alert | ai_recommendation | system
    title: text('title').notNull(),
    message: text('message').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    actionUrl: text('action_url'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('notifications_business_idx').on(table.businessId)],
);

// 21. Audit Logs
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id').references(() => businesses.id, { onDelete: 'set null' }),
    userId: uuid('user_id'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    metadata: jsonb('metadata'),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('audit_logs_business_idx').on(table.businessId)],
);
