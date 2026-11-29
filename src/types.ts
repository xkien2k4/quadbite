export type RoleCode = 'customer' | 'staff' | 'kitchen' | 'admin' | 'owner';

export interface User {
  id: number;
  uid: string;
  username: string;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  roleId: number;
  roleCode: RoleCode;
  roleName: string;
  permissions: string[] | null;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  section: 'main' | 'dessert' | 'drink';
  description: string;
  imageUrl: string;
  isActive: boolean;
  sortOrder: number;
  productCount?: number;
}

export interface ProductSize {
  id?: number;
  productId?: number;
  sizeName: string;
  priceDelta?: number;
  price: number;
  isDefault?: boolean;
}

export interface ProductRecipeItem {
  id?: number;
  ingredientId: number;
  ingredientName?: string;
  unit?: string;
  quantityRequired: number;
}

export interface Product {
  id: number;
  categoryId: number;
  categoryName: string;
  categorySection?: string;
  name: string;
  shortDescription: string;
  description: string;
  imageUrl: string;
  basePrice: number;
  discountPercent: number;
  prepTimeMinutes: number;
  isActive: boolean;
  isFeatured: boolean;
  soldCount: number;
  sizes: ProductSize[];
  recipe?: ProductRecipeItem[];
  reviews?: ProductReview[];
  recommended?: Product[];
}

export interface ProductReview {
  id: number;
  rating: number;
  comment: string;
  createdAt: string;
  userName: string;
  userAvatar?: string;
}

export interface CartItem {
  id: number;
  productId: number;
  sizeName: string;
  unitPrice: number;
  quantity: number;
  productName: string;
  productImage: string;
  shortDescription: string;
  isActive: boolean;
}

export interface CartState {
  cartId: number | null;
  items: CartItem[];
  subtotal: number;
}

export interface Address {
  id: number;
  userId: number;
  label: string;
  recipientName: string;
  phone: string;
  addressLine: string;
  note: string;
  isDefault: boolean;
}

export interface OrderItem {
  id: number;
  orderId: number;
  productId: number | null;
  productName: string;
  productImage: string;
  sizeName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface OrderStatusHistoryEntry {
  status: string;
  timestamp: string;
  actor: string;
  note?: string;
}

export interface Order {
  id: number;
  orderCode: string;
  userId: number | null;
  orderChannel?: 'online' | 'counter';
  recipientName: string;
  recipientPhone: string;
  deliveryAddress: string;
  addressLabel: string | null;
  customerNote: string | null;
  status: 'pending' | 'confirmed' | 'preparing' | 'delivering' | 'completed' | 'cancelled';
  subtotal: number;
  shippingFee: number;
  discountAmount: number;
  totalAmount: number;
  promotionCode: string | null;
  paymentMethod: 'cod' | 'ewallet' | 'bank';
  paymentStatus: 'unpaid' | 'pending' | 'paid' | 'refunded';
  inventoryDeducted: boolean;
  kitchenNotifiedAt?: string | null;
  kitchenNote?: string | null;
  statusHistory: OrderStatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
}

export interface Promotion {
  id: number;
  code: string;
  name: string;
  description: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
  maxUses: number | null;
  usedCount: number;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

export interface Ingredient {
  id: number;
  code: string;
  name: string;
  unit: string;
  stockQuantity: number;
  minStockLevel: number;
  importPrice: number;
  lastImportDate: string | null;
  expiryDate: string;
}

export interface InventoryTransaction {
  id: number;
  ingredientId: number;
  ingredientCode: string;
  ingredientName: string;
  unit: string;
  type: 'import' | 'export' | 'order_deduct' | 'order_refund';
  quantity: number;
  unitCost: number;
  note: string;
  actorName: string | null;
  createdAt: string;
}

export interface PaymentRecord {
  id: number;
  orderId: number;
  orderCode: string;
  orderStatus: string;
  recipientName: string;
  method: string;
  amount: number;
  status: string;
  transactionCode: string;
  isSimulated: boolean;
  paidAt: string | null;
  refundedAt: string | null;
  note: string;
  createdAt: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: string;
  linkUrl: string;
  isRead: boolean;
  createdAt: string;
}

export interface PublicSettings {
  storeName: string;
  storePhone: string;
  storeEmail: string;
  storeAddress: string;
  openHours: string;
  shippingFee: number;
  freeShippingThreshold: number;
  bankName: string;
  bankAccount: string;
  ewalletEnabled: boolean;
  bankEnabled: boolean;
  paymentSimulationMode: boolean;
}

export interface CustomerSummary {
  id: number;
  username: string;
  email: string;
  fullName: string;
  phone: string;
  isActive: boolean;
  createdAt: string;
  orderCount: number;
  totalSpent: number;
  addresses: Address[];
}

export interface StaffMember {
  id: number;
  username: string;
  email: string;
  fullName: string;
  phone: string;
  isActive: boolean;
  roleId: number;
  roleCode: RoleCode;
  roleName: string;
  createdAt: string;
}

export interface RoleDefinition {
  id: number;
  code: RoleCode;
  name: string;
  description: string;
  permissions: string[];
}

export interface OrderReturnRecord {
  id: number;
  returnCode: string;
  orderId: number;
  orderCode: string;
  recipientName: string;
  recipientPhone: string;
  orderItemId: number | null;
  productName: string;
  sizeName: string;
  quantity: number;
  type: 'exchange' | 'refund';
  reason: string;
  replacementProductName: string;
  replacementSizeName: string;
  refundAmount: number;
  status: 'pending' | 'approved' | 'completed' | 'rejected';
  processedByName: string;
  note: string;
  createdAt: string;
}

export interface KitchenQueueData {
  summary: {
    waitingCount: number;
    preparingCount: number;
    readyTodayCount: number;
    totalDishesPending: number;
  };
  aggregatedItems: {
    key: string;
    productName: string;
    sizeName: string;
    totalQuantity: number;
    orderCodes: string[];
  }[];
  orders: Order[];
}

export interface OrderReportData {
  summary: {
    totalOrders: number;
    validOrders: number;
    totalRevenue: number;
    avgOrderValue: number;
    onlineOrders: number;
    counterOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    cancelRate: number;
    returnsCount: number;
    totalRefunded: number;
  };
  byStatus: { status: string; label: string; count: number; revenue: number }[];
  byPayment: { method: string; label: string; count: number; revenue: number }[];
  byChannel: { channel: string; label: string; count: number; revenue: number }[];
  orders: Order[];
}

export interface SystemBackupSummary {
  id: number;
  backupCode: string;
  label: string;
  createdByName: string;
  recordCounts: Record<string, number>;
  sizeBytes: number;
  createdAt: string;
}

export interface AnalyticsData {
  summary: {
    totalRevenue: number;
    completedRevenue: number;
    estimatedProfit: number;
    totalOrders: number;
    processingOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    totalCustomers: number;
    activeProducts: number;
    lowStockCount: number;
  };
  revenueByDay: { label: string; revenue: number; orders: number }[];
  revenueByMonth: { label: string; revenue: number; orders: number }[];
  revenueByYear: { label: string; revenue: number; orders: number }[];
  ordersByStatus: { status: string; label: string; count: number }[];
  topProducts: { name: string; quantity: number; revenue: number }[];
  revenueByCategory: { category: string; revenue: number; quantity: number }[];
  lowStockIngredients: Ingredient[];
  recentOrders: Order[];
}
