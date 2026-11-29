import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  activityLogs,
  ingredients,
  inventoryTransactions,
  notifications,
  orderItems,
  orders,
  productIngredients,
  systemSettings,
} from '../db/schema.ts';

export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  preparing: 'Đang chuẩn bị',
  delivering: 'Đang giao hàng',
  completed: 'Đã hoàn thành',
  cancelled: 'Đã hủy',
};

// Valid order state machine transitions
export const VALID_ORDER_TRANSITIONS: Record<string, string[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['delivering', 'cancelled'],
  delivering: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function parsePositiveInt(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0 || num > 2147483647) return null;
  return num;
}

export function parseValidDate(value: unknown): Date | null {
  if (!value) return null;
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function isValidTransition(fromStatus: string, toStatus: string): boolean {
  if (fromStatus === toStatus) return true;
  return (VALID_ORDER_TRANSITIONS[fromStatus] ?? []).includes(toStatus);
}

export function slugifyVietnamese(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `item-${Date.now()}`;
}

export async function logActivity(params: {
  userId?: number | null;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string | number;
  details?: string;
}) {
  try {
    await db.insert(activityLogs).values({
      userId: params.userId ?? null,
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: params.action,
      entityType: params.entityType,
      entityId: String(params.entityId ?? ''),
      details: params.details ?? '',
    });
  } catch (err) {
    console.error('Failed to log activity:', err);
  }
}

export async function createNotification(params: {
  userId: number;
  title: string;
  message: string;
  type?: 'order' | 'promotion' | 'system' | 'inventory';
  linkUrl?: string;
}) {
  try {
    await db.insert(notifications).values({
      userId: params.userId,
      title: params.title,
      message: params.message,
      type: params.type ?? 'order',
      linkUrl: params.linkUrl ?? '',
    });
  } catch (err) {
    console.error('Failed to create notification:', err);
  }
}

/**
 * Deducts ingredient stock according to product_ingredients BOM exactly ONCE per order.
 * Guarded by orders.inventoryDeducted boolean to guarantee idempotency across status changes.
 */
export async function deductInventoryForOrder(orderId: number, actorUserId?: number | null): Promise<boolean> {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order || order.inventoryDeducted) {
    return false;
  }

  // Atomically claim inventoryDeducted = true only if currently false
  const updated = await db
    .update(orders)
    .set({ inventoryDeducted: true, updatedAt: new Date() })
    .where(sql`${orders.id} = ${orderId} AND ${orders.inventoryDeducted} = false`)
    .returning();

  if (!updated.length) {
    return false;
  }

  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  for (const item of items) {
    if (!item.productId) continue;
    const recipe = await db
      .select()
      .from(productIngredients)
      .where(eq(productIngredients.productId, item.productId));

    const sizeMultiplier = item.sizeName === 'Lớn' ? 1.5 : item.sizeName === 'Vừa' ? 1.25 : 1;

    for (const r of recipe) {
      const deductQty = Number((r.quantityRequired * item.quantity * sizeMultiplier).toFixed(3));
      if (!Number.isFinite(deductQty) || deductQty <= 0) continue;

      await db
        .update(ingredients)
        .set({
          stockQuantity: sql`GREATEST(0, ${ingredients.stockQuantity} - ${deductQty})`,
          updatedAt: new Date(),
        })
        .where(eq(ingredients.id, r.ingredientId));

      await db.insert(inventoryTransactions).values({
        ingredientId: r.ingredientId,
        type: 'order_deduct',
        quantity: deductQty,
        unitCost: 0,
        referenceOrderId: orderId,
        note: `Xuất kho tự động cho đơn ${order.orderCode} (${item.productName} x${item.quantity})`,
        createdBy: actorUserId ?? null,
      });
    }
  }

  return true;
}

export async function getSettingsMap(): Promise<Record<string, string>> {
  const rows = await db.select().from(systemSettings);
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return map;
}

export function generateOrderCode(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomInt(1000, 9999);
  return `QB-${y}${m}${d}-${rand}`;
}

export function saveBase64Image(dataUrl: string): string {
  const match = /^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i.exec(dataUrl);
  if (!match) {
    throw new Error('Định dạng ảnh không hợp lệ (chỉ hỗ trợ PNG, JPG, WEBP).');
  }
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 5 * 1024 * 1024) {
    throw new Error('Dung lượng ảnh tối đa 5MB.');
  }

  const uploadsDir = path.resolve(process.cwd(), 'public', 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  const fileName = `dish_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(uploadsDir, fileName), buffer);
  return `/uploads/${fileName}`;
}
