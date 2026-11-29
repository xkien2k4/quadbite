import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. roles: Vai trò người dùng
export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // customer | staff | admin | owner
  name: text('name').notNull(),
  description: text('description').default(''),
  permissions: jsonb('permissions').$type<string[]>().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. users: Tài khoản người dùng
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase UID hoặc local UID
  username: text('username').notNull().unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  fullName: text('full_name').notNull(),
  phone: text('phone').default(''),
  avatarUrl: text('avatar_url').default(''),
  roleId: integer('role_id')
    .references(() => roles.id)
    .notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  resetToken: text('reset_token'),
  resetTokenExpires: timestamp('reset_token_expires'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 3. categories: Danh mục món ăn
export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  section: text('section').notNull().default('main'), // main | dessert | drink
  description: text('description').default(''),
  imageUrl: text('image_url').default(''),
  isActive: boolean('is_active').default(true).notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. products: Món ăn
export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  categoryId: integer('category_id')
    .references(() => categories.id)
    .notNull(),
  name: text('name').notNull(),
  shortDescription: text('short_description').notNull().default(''),
  description: text('description').notNull().default(''),
  imageUrl: text('image_url').notNull().default(''),
  basePrice: integer('base_price').notNull(),
  discountPercent: integer('discount_percent').default(0).notNull(),
  prepTimeMinutes: integer('prep_time_minutes').default(15).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  isFeatured: boolean('is_featured').default(false).notNull(),
  soldCount: integer('sold_count').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 5. product_sizes: Kích thước và giá bán
export const productSizes = pgTable('product_sizes', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  sizeName: text('size_name').notNull(), // Nhỏ | Vừa | Lớn
  priceDelta: integer('price_delta').default(0).notNull(),
  price: integer('price').notNull(),
  isDefault: boolean('is_default').default(false).notNull(),
});

// 6. carts: Giỏ hàng
export const carts = pgTable('carts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  sessionKey: text('session_key').unique(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 7. cart_items: Chi tiết giỏ hàng
export const cartItems = pgTable('cart_items', {
  id: serial('id').primaryKey(),
  cartId: integer('cart_id')
    .references(() => carts.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  sizeName: text('size_name').notNull().default('Nhỏ'),
  unitPrice: integer('unit_price').notNull(),
  quantity: integer('quantity').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 8. addresses: Địa chỉ khách hàng
export const addresses = pgTable('addresses', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull().default('Nhà riêng'), // Nhà riêng | Công ty | Khách sạn
  recipientName: text('recipient_name').notNull(),
  phone: text('phone').notNull(),
  addressLine: text('address_line').notNull(),
  note: text('note').default(''),
  isDefault: boolean('is_default').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 9. promotions: Khuyến mãi
export const promotions = pgTable('promotions', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').default(''),
  discountType: text('discount_type').notNull().default('percent'), // percent | fixed
  discountValue: integer('discount_value').notNull(),
  minOrderAmount: integer('min_order_amount').default(0).notNull(),
  maxDiscountAmount: integer('max_discount_amount'),
  maxUses: integer('max_uses'),
  usedCount: integer('used_count').default(0).notNull(),
  startsAt: timestamp('starts_at').notNull(),
  endsAt: timestamp('ends_at').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export interface OrderStatusHistoryEntry {
  status: string;
  timestamp: string;
  actor: string;
  note?: string;
}

// 10. orders: Đơn hàng
export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderCode: text('order_code').notNull().unique(),
  idempotencyKey: text('idempotency_key').unique(),
  userId: integer('user_id').references(() => users.id),
  orderChannel: text('order_channel').notNull().default('online'), // online | counter
  recipientName: text('recipient_name').notNull(),
  recipientPhone: text('recipient_phone').notNull(),
  deliveryAddress: text('delivery_address').notNull(),
  addressLabel: text('address_label').default('Nhà riêng'),
  customerNote: text('customer_note').default(''),
  status: text('status').notNull().default('pending'), // pending | confirmed | preparing | delivering | completed | cancelled
  subtotal: integer('subtotal').notNull(),
  shippingFee: integer('shipping_fee').default(0).notNull(),
  discountAmount: integer('discount_amount').default(0).notNull(),
  totalAmount: integer('total_amount').notNull(),
  promotionId: integer('promotion_id').references(() => promotions.id),
  promotionCode: text('promotion_code'),
  paymentMethod: text('payment_method').notNull().default('cod'), // cod | ewallet | bank
  paymentStatus: text('payment_status').notNull().default('unpaid'), // unpaid | pending | paid | refunded
  inventoryDeducted: boolean('inventory_deducted').default(false).notNull(),
  kitchenNotifiedAt: timestamp('kitchen_notified_at'),
  kitchenNote: text('kitchen_note').default(''),
  statusHistory: jsonb('status_history').$type<OrderStatusHistoryEntry[]>().default([]).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 11. order_items: Chi tiết đơn hàng
export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
  productName: text('product_name').notNull(),
  productImage: text('product_image').default(''),
  sizeName: text('size_name').notNull().default('Nhỏ'),
  quantity: integer('quantity').notNull(),
  unitPrice: integer('unit_price').notNull(),
  totalPrice: integer('total_price').notNull(),
});

// 12. payments: Thanh toán
export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  method: text('method').notNull(), // cod | ewallet | bank
  amount: integer('amount').notNull(),
  status: text('status').notNull().default('unpaid'), // unpaid | pending | paid | refunded
  transactionCode: text('transaction_code').notNull().unique(),
  isSimulated: boolean('is_simulated').default(false).notNull(),
  paidAt: timestamp('paid_at'),
  refundedAt: timestamp('refunded_at'),
  note: text('note').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 13. promotion_usages: Lịch sử sử dụng mã giảm giá
export const promotionUsages = pgTable('promotion_usages', {
  id: serial('id').primaryKey(),
  promotionId: integer('promotion_id')
    .references(() => promotions.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  discountApplied: integer('discount_applied').notNull(),
  usedAt: timestamp('used_at').defaultNow().notNull(),
});

// 14. ingredients: Nguyên liệu
export const ingredients = pgTable('ingredients', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  unit: text('unit').notNull().default('kg'),
  stockQuantity: doublePrecision('stock_quantity').default(0).notNull(),
  minStockLevel: doublePrecision('min_stock_level').default(5).notNull(),
  importPrice: integer('import_price').default(0).notNull(),
  lastImportDate: timestamp('last_import_date').defaultNow(),
  expiryDate: text('expiry_date').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 15. inventory_transactions: Lịch sử nhập xuất kho
export const inventoryTransactions = pgTable('inventory_transactions', {
  id: serial('id').primaryKey(),
  ingredientId: integer('ingredient_id')
    .references(() => ingredients.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull(), // import | export | order_deduct | order_refund
  quantity: doublePrecision('quantity').notNull(),
  unitCost: integer('unit_cost').default(0).notNull(),
  referenceOrderId: integer('reference_order_id').references(() => orders.id, { onDelete: 'set null' }),
  note: text('note').default(''),
  createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 16. product_ingredients: Định mức nguyên liệu cho từng món
export const productIngredients = pgTable('product_ingredients', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  ingredientId: integer('ingredient_id')
    .references(() => ingredients.id, { onDelete: 'cascade' })
    .notNull(),
  quantityRequired: doublePrecision('quantity_required').notNull(),
});

// 17. reviews: Đánh giá món ăn
export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
  rating: integer('rating').notNull(),
  comment: text('comment').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 18. notifications: Thông báo
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull().default('order'), // order | promotion | system | inventory
  linkUrl: text('link_url').default(''),
  isRead: boolean('is_read').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 19. activity_logs: Nhật ký hoạt động
export const activityLogs = pgTable('activity_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  actorName: text('actor_name').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').default(''),
  details: text('details').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 20. system_settings: Cài đặt cửa hàng & hệ thống
export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 21. contact_messages: Tin nhắn liên hệ từ khách hàng
export const contactMessages = pgTable('contact_messages', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull(),
  subject: text('subject').notNull().default('Tư vấn & Đặt món'),
  message: text('message').notNull(),
  status: text('status').notNull().default('new'), // new | read | resolved
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 22. order_returns: Xử lý đổi trả món tại quầy
export const orderReturns = pgTable('order_returns', {
  id: serial('id').primaryKey(),
  returnCode: text('return_code').notNull().unique(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  orderItemId: integer('order_item_id').references(() => orderItems.id, { onDelete: 'set null' }),
  productName: text('product_name').notNull(),
  sizeName: text('size_name').notNull().default('Nhỏ'),
  quantity: integer('quantity').notNull().default(1),
  type: text('type').notNull().default('exchange'), // exchange | refund
  reason: text('reason').notNull(),
  replacementProductName: text('replacement_product_name').default(''),
  replacementSizeName: text('replacement_size_name').default(''),
  refundAmount: integer('refund_amount').default(0).notNull(),
  status: text('status').notNull().default('completed'), // pending | approved | completed | rejected
  processedBy: integer('processed_by').references(() => users.id, { onDelete: 'set null' }),
  processedByName: text('processed_by_name').default(''),
  note: text('note').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 23. system_backups: Sao lưu & khôi phục dữ liệu hệ thống
export const systemBackups = pgTable('system_backups', {
  id: serial('id').primaryKey(),
  backupCode: text('backup_code').notNull().unique(),
  label: text('label').notNull(),
  createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdByName: text('created_by_name').notNull().default(''),
  recordCounts: jsonb('record_counts').$type<Record<string, number>>().default({}).notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  sizeBytes: integer('size_bytes').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Drizzle Relations
export const rolesRelations = relations(roles, ({ many }) => ({
  users: many(users),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  role: one(roles, { fields: [users.roleId], references: [roles.id] }),
  addresses: many(addresses),
  orders: many(orders),
  reviews: many(reviews),
  notifications: many(notifications),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, { fields: [products.categoryId], references: [categories.id] }),
  sizes: many(productSizes),
  ingredients: many(productIngredients),
  reviews: many(reviews),
}));

export const productSizesRelations = relations(productSizes, ({ one }) => ({
  product: one(products, { fields: [productSizes.productId], references: [products.id] }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, { fields: [orders.userId], references: [users.id] }),
  promotion: one(promotions, { fields: [orders.promotionId], references: [promotions.id] }),
  items: many(orderItems),
  payments: many(payments),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  product: one(products, { fields: [orderItems.productId], references: [products.id] }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  order: one(orders, { fields: [payments.orderId], references: [orders.id] }),
}));
