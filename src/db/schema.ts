import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  bigint,
  numeric,
  timestamp,
  date,
  jsonb,
  inet,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

// 1. User Profiles (linked to auth.users.id in Supabase)
export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey(),
  email: text('email'),
  fullName: text('full_name'),
  phone: text('phone'),
  preferredLanguage: text('preferred_language').default('ta-en'),
  avatarUrl: text('avatar_url'),
  onboardingCompleted: boolean('onboarding_completed').default(false),
  voiceConsentGiven: boolean('voice_consent_given').default(false),
  voiceConsentAt: timestamp('voice_consent_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// 2. Businesses
export const businesses = pgTable(
  'businesses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    businessName: text('business_name').notNull(),
    businessType: text('business_type'),
    description: text('description'),
    phone: text('phone'),
    email: text('email'),
    website: text('website'),
    addressLine: text('address_line'),
    city: text('city'),
    state: text('state'),
    postalCode: text('postal_code'),
    country: text('country').default('India'),
    logoUrl: text('logo_url'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [index('businesses_owner_idx').on(table.ownerId)],
);

// 3. Business Settings
export const businessSettings = pgTable(
  'business_settings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    preferredLanguage: text('preferred_language').notNull().default('ta-en'),
    currency: text('currency').notNull().default('INR'),
    timezone: text('timezone').notNull().default('Asia/Kolkata'),
    gstRegistered: boolean('gst_registered').notNull().default(false),
    gstNumber: text('gst_number'),
    notificationPreferences: jsonb('notification_preferences')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [uniqueIndex('business_settings_business_id_key').on(table.businessId)],
);

// 4. Business Members (RBAC: owner | manager | employee | staff)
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
    role: text('role').notNull().default('employee'), // owner | manager | employee | staff
    invitationStatus: text('invitation_status').notNull().default('active'), // pending | active | removed
    joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [
    uniqueIndex('unique_business_member').on(table.businessId, table.userId),
    index('business_members_user_idx').on(table.userId),
  ],
);

// 5. Suppliers (phone is NOT NULL in Supabase DB)
export const suppliers = pgTable(
  'suppliers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    supplierName: text('supplier_name').notNull(),
    contactPerson: text('contact_person'),
    email: text('email'),
    phone: text('phone').notNull(),
    alternatePhone: text('alternate_phone'),
    supplierCategory: text('supplier_category'),
    gstNumber: text('gst_number'),
    addressLine: text('address_line'),
    city: text('city'),
    state: text('state'),
    postalCode: text('postal_code'),
    country: text('country').notNull().default('India'),
    paymentTerms: text('payment_terms'),
    notes: text('notes'),
    rating: numeric('rating', { precision: 3, scale: 2 }),
    status: text('status').notNull().default('active'), // active | inactive | blocked
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [index('suppliers_business_idx').on(table.businessId)],
);

// 6. Supplier Products
export const supplierProducts = pgTable(
  'supplier_products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    supplierId: uuid('supplier_id')
      .notNull()
      .references(() => suppliers.id, { onDelete: 'cascade' }),
    materialName: text('material_name').notNull(),
    materialCategory: text('material_category'),
    supplierProductCode: text('supplier_product_code'),
    unit: text('unit').notNull().default('piece'),
    unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).notNull().default('0'),
    minimumOrderQuantity: numeric('minimum_order_quantity', { precision: 12, scale: 3 })
      .notNull()
      .default('1'),
    availableQuantity: numeric('available_quantity', { precision: 12, scale: 3 }),
    leadTimeDays: integer('lead_time_days'),
    isAvailable: boolean('is_available').notNull().default(true),
    notes: text('notes'),
    lastPriceUpdatedAt: timestamp('last_price_updated_at', { withTimezone: true }).defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [
    uniqueIndex('unique_supplier_material').on(table.supplierId, table.materialName),
    index('supplier_products_supplier_idx').on(table.supplierId),
  ],
);

// 7. Supplier Price History (price_change & price_change_percentage are GENERATED ALWAYS in DB — omit on insert)
export const supplierPriceHistory = pgTable(
  'supplier_price_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    supplierProductId: uuid('supplier_product_id')
      .notNull()
      .references(() => supplierProducts.id, { onDelete: 'cascade' }),
    previousPrice: numeric('previous_price', { precision: 12, scale: 2 }),
    newPrice: numeric('new_price', { precision: 12, scale: 2 }).notNull(),
    priceChange: numeric('price_change', { precision: 12, scale: 2 }),
    priceChangePercentage: numeric('price_change_percentage', { precision: 8, scale: 2 }),
    changeReason: text('change_reason'),
    recordedBy: uuid('recorded_by').references(() => profiles.id, { onDelete: 'set null' }),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
    notes: text('notes'),
  },
  (table) => [index('supplier_price_history_sp_idx').on(table.supplierProductId)],
);

// 8. Products (status CHECK: active | inactive | archived)
export const products = pgTable(
  'products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    category: text('category'),
    sku: text('sku'),
    sellingPrice: numeric('selling_price', { precision: 12, scale: 2 }).notNull().default('0'),
    unit: text('unit').notNull().default('piece'),
    status: text('status').notNull().default('active'), // active | inactive | archived
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index('products_business_idx').on(table.businessId),
    uniqueIndex('unique_product_sku_per_business').on(table.businessId, table.sku),
  ],
);

// 9. Product Images
export const productImages = pgTable(
  'product_images',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    storagePath: text('storage_path').notNull(),
    imageUrl: text('image_url'),
    fileName: text('file_name'),
    fileType: text('file_type'),
    fileSize: bigint('file_size', { mode: 'number' }),
    altText: text('alt_text'),
    isPrimary: boolean('is_primary').notNull().default(false),
    displayOrder: integer('display_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [index('product_images_product_idx').on(table.productId)],
);

// 10. Product Materials (total_cost is GENERATED ALWAYS in DB — omit on insert)
export const productMaterials = pgTable(
  'product_materials',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    materialName: text('material_name').notNull(),
    materialCategory: text('material_category'),
    quantity: numeric('quantity', { precision: 12, scale: 3 }).notNull().default('1'),
    unit: text('unit').notNull().default('piece'),
    costPerUnit: numeric('cost_per_unit', { precision: 12, scale: 2 }).notNull().default('0'),
    totalCost: numeric('total_cost', { precision: 12, scale: 2 }),
    supplierName: text('supplier_name'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [index('product_materials_product_idx').on(table.productId)],
);

// 11. Product Costs (total_cost & cost_per_unit are GENERATED ALWAYS in DB — omit on insert)
export const productCosts = pgTable(
  'product_costs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    materialCost: numeric('material_cost', { precision: 12, scale: 2 }).notNull().default('0'),
    labourCost: numeric('labour_cost', { precision: 12, scale: 2 }).notNull().default('0'),
    electricityCost: numeric('electricity_cost', { precision: 12, scale: 2 }).notNull().default('0'),
    packagingCost: numeric('packaging_cost', { precision: 12, scale: 2 }).notNull().default('0'),
    transportationCost: numeric('transportation_cost', { precision: 12, scale: 2 })
      .notNull()
      .default('0'),
    overheadCost: numeric('overhead_cost', { precision: 12, scale: 2 }).notNull().default('0'),
    otherCost: numeric('other_cost', { precision: 12, scale: 2 }).notNull().default('0'),
    totalCost: numeric('total_cost', { precision: 12, scale: 2 }),
    productionQuantity: numeric('production_quantity', { precision: 12, scale: 3 })
      .notNull()
      .default('1'),
    costPerUnit: numeric('cost_per_unit', { precision: 12, scale: 2 }),
    notes: text('notes'),
    calculatedAt: timestamp('calculated_at', { withTimezone: true }).defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [index('product_costs_product_idx').on(table.productId)],
);

// 12. Cost History (cost_change is GENERATED ALWAYS in DB — omit on insert)
export const costHistory = pgTable(
  'cost_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    productCostId: uuid('product_cost_id').references(() => productCosts.id, {
      onDelete: 'set null',
    }),
    previousCost: numeric('previous_cost', { precision: 12, scale: 2 }),
    newCost: numeric('new_cost', { precision: 12, scale: 2 }).notNull(),
    costChange: numeric('cost_change', { precision: 12, scale: 2 }),
    changePercentage: numeric('change_percentage', { precision: 8, scale: 2 }),
    changeReason: text('change_reason'),
    recordedBy: uuid('recorded_by').references(() => profiles.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('cost_history_product_idx').on(table.productId)],
);

// 13. Pricing Rules (pricing_method CHECK: profit_margin | markup | fixed_price | competitive)
export const pricingRules = pgTable(
  'pricing_rules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'cascade' }),
    ruleName: text('rule_name').notNull(),
    pricingMethod: text('pricing_method').notNull().default('profit_margin'),
    targetProfitMargin: numeric('target_profit_margin', { precision: 6, scale: 2 }),
    markupPercentage: numeric('markup_percentage', { precision: 6, scale: 2 }),
    fixedPrice: numeric('fixed_price', { precision: 12, scale: 2 }),
    minimumPrice: numeric('minimum_price', { precision: 12, scale: 2 }),
    maximumPrice: numeric('maximum_price', { precision: 12, scale: 2 }),
    isDefault: boolean('is_default').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [index('pricing_rules_business_idx').on(table.businessId)],
);

// 14. Inventory (1-to-1 per product_id)
export const inventory = pgTable(
  'inventory',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    quantityAvailable: numeric('quantity_available', { precision: 12, scale: 3 })
      .notNull()
      .default('0'),
    quantityReserved: numeric('quantity_reserved', { precision: 12, scale: 3 })
      .notNull()
      .default('0'),
    minimumStockLevel: numeric('minimum_stock_level', { precision: 12, scale: 3 })
      .notNull()
      .default('5'),
    unit: text('unit').notNull().default('piece'),
    lastRestockedAt: timestamp('last_restocked_at', { withTimezone: true }),
    lastUpdatedAt: timestamp('last_updated_at', { withTimezone: true }).defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [uniqueIndex('inventory_product_id_key').on(table.productId)],
);

// 15. Stock Movements
export const stockMovements = pgTable(
  'stock_movements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    movementType: text('movement_type').notNull(), // purchase | sale | return | adjustment | damage | production | transfer
    quantity: numeric('quantity', { precision: 12, scale: 3 }).notNull(),
    direction: text('direction').notNull(), // in | out
    referenceNumber: text('reference_number'),
    unitCost: numeric('unit_cost', { precision: 12, scale: 2 }),
    notes: text('notes'),
    performedBy: uuid('performed_by').references(() => profiles.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('stock_movements_product_idx').on(table.productId)],
);

// 16. Sales (total_amount is GENERATED ALWAYS in DB — omit on insert)
export const sales = pgTable(
  'sales',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    saleNumber: text('sale_number').notNull(),
    customerName: text('customer_name'),
    customerPhone: text('customer_phone'),
    customerEmail: text('customer_email'),
    customerAddress: text('customer_address'),
    saleDate: timestamp('sale_date', { withTimezone: true }).notNull().defaultNow(),
    status: text('status').notNull().default('completed'), // draft | pending | confirmed | completed | cancelled | refunded
    paymentStatus: text('payment_status').notNull().default('unpaid'), // unpaid | partially_paid | paid | refunded | partially_refunded | overdue
    paymentMethod: text('payment_method'), // cash | upi | card | bank_transfer | cheque | credit | other
    subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull().default('0'),
    taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    shippingAmount: numeric('shipping_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    totalAmount: numeric('total_amount', { precision: 12, scale: 2 }),
    amountPaid: numeric('amount_paid', { precision: 12, scale: 2 }).notNull().default('0'),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => profiles.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('unique_sale_number_per_business').on(table.businessId, table.saleNumber),
    index('sales_business_idx').on(table.businessId),
  ],
);

// 17. Sale Items (line_subtotal, taxable_amount, tax_amount, line_total are GENERATED ALWAYS — omit on insert)
export const saleItems = pgTable(
  'sale_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    saleId: uuid('sale_id')
      .notNull()
      .references(() => sales.id, { onDelete: 'cascade' }),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    productName: text('product_name').notNull(),
    productSku: text('product_sku'),
    quantity: numeric('quantity', { precision: 12, scale: 3 }).notNull().default('1'),
    unit: text('unit').notNull().default('piece'),
    unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    taxPercentage: numeric('tax_percentage', { precision: 6, scale: 2 }).notNull().default('0'),
    lineSubtotal: numeric('line_subtotal', { precision: 12, scale: 2 }),
    taxableAmount: numeric('taxable_amount', { precision: 12, scale: 2 }),
    taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }),
    lineTotal: numeric('line_total', { precision: 12, scale: 2 }),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('sale_items_sale_idx').on(table.saleId)],
);

// 18. Expenses
export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    expenseNumber: text('expense_number'),
    category: text('category').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    paymentMethod: text('payment_method'),
    paymentStatus: text('payment_status').notNull().default('paid'),
    expenseDate: date('expense_date').notNull().defaultNow(),
    dueDate: date('due_date'),
    vendorName: text('vendor_name'),
    vendorPhone: text('vendor_phone'),
    receiptUrl: text('receipt_url'),
    isRecurring: boolean('is_recurring').notNull().default(false),
    recurrenceFrequency: text('recurrence_frequency'),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => profiles.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('expenses_business_idx').on(table.businessId)],
);

// 19. Conversations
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
    title: text('title').default('New Conversation'),
    conversationType: text('conversation_type').notNull().default('general'),
    preferredLanguage: text('preferred_language').default('ta-en'),
    inputMode: text('input_mode').notNull().default('text'), // text | voice | mixed
    status: text('status').notNull().default('active'), // active | archived | deleted
    contextData: jsonb('context_data').$type<Record<string, unknown>>().notNull().default({}),
    messageCount: integer('message_count').notNull().default(0),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('conversations_business_idx').on(table.businessId)],
);

// 20. Conversation Messages
export const conversationMessages = pgTable(
  'conversation_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => profiles.id, { onDelete: 'set null' }),
    role: text('role').notNull(), // user | assistant | system | tool
    content: text('content').notNull().default(''),
    messageType: text('message_type').notNull().default('text'),
    language: text('language'),
    aiModel: text('ai_model'),
    tokenUsage: jsonb('token_usage').$type<Record<string, unknown>>().default({}),
    responseTimeMs: integer('response_time_ms'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    isEdited: boolean('is_edited').notNull().default(false),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('conversation_messages_conv_idx').on(table.conversationId)],
);

// 21. Voice Transcripts
export const voiceTranscripts = pgTable(
  'voice_transcripts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    messageId: uuid('message_id').references(() => conversationMessages.id, {
      onDelete: 'set null',
    }),
    userId: uuid('user_id').references(() => profiles.id, { onDelete: 'set null' }),
    audioStoragePath: text('audio_storage_path'),
    originalLanguage: text('original_language'),
    detectedLanguage: text('detected_language'),
    transcriptText: text('transcript_text').notNull().default(''),
    translatedText: text('translated_text'),
    transcriptionProvider: text('transcription_provider').default('gemini'),
    transcriptionModel: text('transcription_model'),
    confidenceScore: numeric('confidence_score', { precision: 4, scale: 3 }),
    durationSeconds: numeric('duration_seconds', { precision: 8, scale: 2 }),
    processingStatus: text('processing_status').notNull().default('pending'), // pending | processing | completed | failed
    errorMessage: text('error_message'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('voice_transcripts_conv_idx').on(table.conversationId)],
);

// 22. AI Generations (stores marketing generations, pricing suggestions, cost analyses, etc.)
export const aiGenerations = pgTable(
  'ai_generations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => profiles.id, { onDelete: 'set null' }),
    conversationId: uuid('conversation_id').references(() => conversations.id, {
      onDelete: 'set null',
    }),
    messageId: uuid('message_id').references(() => conversationMessages.id, {
      onDelete: 'set null',
    }),
    generationType: text('generation_type').notNull(),
    inputPrompt: text('input_prompt'),
    inputData: jsonb('input_data').$type<Record<string, unknown>>().notNull().default({}),
    generatedContent: text('generated_content').notNull().default(''),
    generatedData: jsonb('generated_data').$type<Record<string, unknown>>().notNull().default({}),
    language: text('language').default('en'),
    aiProvider: text('ai_provider').notNull().default('gemini'),
    aiModel: text('ai_model'),
    tokenUsage: jsonb('token_usage').$type<Record<string, unknown>>().notNull().default({}),
    generationStatus: text('generation_status').notNull().default('completed'),
    errorMessage: text('error_message'),
    generationTimeMs: integer('generation_time_ms'),
    userFeedback: text('user_feedback'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('ai_generations_business_idx').on(table.businessId)],
);

// 23. Marketing Content
export const marketingContent = pgTable(
  'marketing_content',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => profiles.id, { onDelete: 'set null' }),
    aiGenerationId: uuid('ai_generation_id').references(() => aiGenerations.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    contentType: text('content_type').notNull(),
    platform: text('platform'),
    content: text('content').notNull().default(''),
    language: text('language').notNull().default('en'),
    hashtags: text('hashtags').array().default([]),
    callToAction: text('call_to_action'),
    mediaUrls: text('media_urls').array().default([]),
    campaignName: text('campaign_name'),
    status: text('status').notNull().default('draft'),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    performanceData: jsonb('performance_data').$type<Record<string, unknown>>().notNull().default({}),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('marketing_content_business_idx').on(table.businessId)],
);

// 24. Digital Catalogues
export const catalogues = pgTable(
  'catalogues',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    createdBy: uuid('created_by').references(() => profiles.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    description: text('description'),
    slug: text('slug').notNull(),
    coverImageUrl: text('cover_image_url'),
    themeSettings: jsonb('theme_settings').$type<Record<string, unknown>>().notNull().default({}),
    language: text('language').notNull().default('en'),
    currency: text('currency').notNull().default('INR'),
    status: text('status').notNull().default('draft'), // draft | published | archived
    isPublic: boolean('is_public').notNull().default(true),
    showPrices: boolean('show_prices').notNull().default(true),
    showBusinessContact: boolean('show_business_contact').notNull().default(true),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    viewCount: integer('view_count').notNull().default(0),
    seoTitle: text('seo_title'),
    seoDescription: text('seo_description'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('unique_catalogue_slug').on(table.slug),
    index('catalogues_business_idx').on(table.businessId),
  ],
);

// 25. Catalogue Items
export const catalogueItems = pgTable(
  'catalogue_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    catalogueId: uuid('catalogue_id')
      .notNull()
      .references(() => catalogues.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    displayTitle: text('display_title'),
    displayDescription: text('display_description'),
    displayPrice: numeric('display_price', { precision: 12, scale: 2 }),
    displayImageUrl: text('display_image_url'),
    displayOrder: integer('display_order').notNull().default(0),
    isFeatured: boolean('is_featured').notNull().default(false),
    isVisible: boolean('is_visible').notNull().default(true),
    customBadge: text('custom_badge'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('unique_catalogue_product').on(table.catalogueId, table.productId)],
);

// 26. Catalogue Views
export const catalogueViews = pgTable(
  'catalogue_views',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    catalogueId: uuid('catalogue_id')
      .notNull()
      .references(() => catalogues.id, { onDelete: 'cascade' }),
    visitorId: text('visitor_id'),
    sessionId: text('session_id'),
    source: text('source'),
    referrerUrl: text('referrer_url'),
    deviceType: text('device_type'),
    browser: text('browser'),
    operatingSystem: text('operating_system'),
    country: text('country'),
    city: text('city'),
    viewedAt: timestamp('viewed_at', { withTimezone: true }).notNull().defaultNow(),
    durationSeconds: integer('duration_seconds'),
    pagesViewed: integer('pages_viewed').notNull().default(1),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  },
  (table) => [index('catalogue_views_cat_idx').on(table.catalogueId)],
);

// 27. Notifications
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => profiles.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    message: text('message').notNull(),
    notificationType: text('notification_type').notNull(),
    priority: text('priority').notNull().default('normal'),
    referenceType: text('reference_type'),
    referenceId: uuid('reference_id'),
    actionUrl: text('action_url'),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at', { withTimezone: true }),
    isArchived: boolean('is_archived').notNull().default(false),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('notifications_business_idx').on(table.businessId)],
);

// 28. Audit Logs
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id').references(() => businesses.id, { onDelete: 'set null' }),
    userId: uuid('user_id').references(() => profiles.id, { onDelete: 'set null' }),
    action: text('action').notNull(), // create | update | delete | view | login | logout | export | import | publish | archive | restore | other
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id'),
    description: text('description'),
    oldValues: jsonb('old_values').$type<Record<string, unknown>>(),
    newValues: jsonb('new_values').$type<Record<string, unknown>>(),
    changedFields: text('changed_fields').array(),
    ipAddress: inet('ip_address'),
    userAgent: text('user_agent'),
    requestId: text('request_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('audit_logs_business_idx').on(table.businessId)],
);
