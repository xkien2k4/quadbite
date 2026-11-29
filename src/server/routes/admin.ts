import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { and, asc, count, desc, eq, gte, ilike, inArray, lte, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  activityLogs,
  addresses,
  categories,
  ingredients,
  inventoryTransactions,
  orderItems,
  orderReturns,
  orders,
  payments,
  productIngredients,
  products,
  productSizes,
  promotions,
  promotionUsages,
  roles,
  systemBackups,
  systemSettings,
  users,
} from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import { AuthRequest, requireAuth, requireRoles } from '../../middleware/auth.ts';
import {
  createNotification,
  deductInventoryForOrder,
  generateOrderCode,
  getSettingsMap,
  isValidEmail,
  isValidTransition,
  logActivity,
  ORDER_STATUS_LABELS,
  parsePositiveInt,
  parseValidDate,
  saveBase64Image,
  slugifyVietnamese,
} from '../helpers.ts';

const router = Router();

router.use(async (_req, _res, next) => {
  try {
    await ensureSeeded();
    next();
  } catch (err) {
    next(err);
  }
});

router.use(requireAuth);

const STAFF_AND_ABOVE = requireRoles(['staff', 'admin', 'owner']);
const KITCHEN_ACCESS = requireRoles(['kitchen', 'admin', 'owner']);
const ADMIN_AND_OWNER = requireRoles(['admin', 'owner']);

// ======================== IMAGE UPLOAD ========================

router.post('/upload', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const { dataUrl } = req.body ?? {};
    if (!dataUrl || typeof dataUrl !== 'string') {
      return res.status(400).json({ error: 'Thiếu dữ liệu ảnh tải lên.' });
    }
    const imageUrl = saveBase64Image(dataUrl);
    res.json({ imageUrl });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Tải ảnh thất bại.';
    res.status(400).json({ error: message });
  }
});

// ======================== OVERVIEW & ANALYTICS ========================

function resolveDateRange(preset?: string, from?: string, to?: string): { start: Date; end: Date } {
  const parsedEnd = to ? parseValidDate(`${to}T23:59:59.999Z`) : null;
  let end = parsedEnd ?? new Date();
  let start = new Date(end);

  switch (preset) {
    case 'today':
      start.setHours(0, 0, 0, 0);
      break;
    case '7d':
      start = new Date(end.getTime() - 6 * 24 * 60 * 60 * 1000);
      start.setHours(0, 0, 0, 0);
      break;
    case '30d':
      start = new Date(end.getTime() - 29 * 24 * 60 * 60 * 1000);
      start.setHours(0, 0, 0, 0);
      break;
    case 'month':
      start = new Date(end.getFullYear(), end.getMonth(), 1);
      break;
    case 'year':
      start = new Date(end.getFullYear(), 0, 1);
      break;
    case 'custom': {
      const parsedStart = from ? parseValidDate(`${from}T00:00:00.000Z`) : null;
      start = parsedStart ?? new Date(end.getTime() - 29 * 24 * 60 * 60 * 1000);
      break;
    }
    default:
      start = new Date(end.getTime() - 29 * 24 * 60 * 60 * 1000);
      start.setHours(0, 0, 0, 0);
  }
  if (start.getTime() > end.getTime()) {
    const tmp = start;
    start = end;
    end = tmp;
  }
  return { start, end };
}

router.get('/analytics', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const preset = String(req.query.preset || '30d');
    const from = req.query.from ? String(req.query.from) : undefined;
    const to = req.query.to ? String(req.query.to) : undefined;
    const { start, end } = resolveDateRange(preset, from, to);

    const allOrders = await db
      .select()
      .from(orders)
      .where(and(gte(orders.createdAt, start), lte(orders.createdAt, end)))
      .orderBy(asc(orders.createdAt));

    const validOrders = allOrders.filter((o) => o.status !== 'cancelled');
    const completedOrders = allOrders.filter((o) => o.status === 'completed');
    const processingOrders = allOrders.filter((o) =>
      ['pending', 'confirmed', 'preparing', 'delivering'].includes(o.status)
    );

    const totalRevenue = validOrders.reduce((s, o) => s + o.totalAmount, 0);
    const completedRevenue = completedOrders.reduce((s, o) => s + o.totalAmount, 0);

    const [customerRole] = await db.select().from(roles).where(eq(roles.code, 'customer')).limit(1);
    const [customerCountRow] = customerRole
      ? await db.select({ value: count() }).from(users).where(eq(users.roleId, customerRole.id))
      : [{ value: 0 }];
    const [activeProductRow] = await db
      .select({ value: count() })
      .from(products)
      .where(eq(products.isActive, true));

    // Low stock ingredients
    const allIngredients = await db.select().from(ingredients);
    const lowStockIngredients = allIngredients.filter((i) => i.stockQuantity <= i.minStockLevel);

    // Revenue by day / month / year
    const dailyMap = new Map<string, { label: string; revenue: number; orders: number }>();
    const monthlyMap = new Map<string, { label: string; revenue: number; orders: number }>();
    const yearlyMap = new Map<string, { label: string; revenue: number; orders: number }>();

    for (const o of validOrders) {
      const dt = new Date(o.createdAt);
      const dayKey = `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const monthKey = `T${dt.getMonth() + 1}/${dt.getFullYear()}`;
      const yearKey = String(dt.getFullYear());

      const dEntry = dailyMap.get(dayKey) ?? { label: dayKey, revenue: 0, orders: 0 };
      dEntry.revenue += o.totalAmount;
      dEntry.orders += 1;
      dailyMap.set(dayKey, dEntry);

      const mEntry = monthlyMap.get(monthKey) ?? { label: monthKey, revenue: 0, orders: 0 };
      mEntry.revenue += o.totalAmount;
      mEntry.orders += 1;
      monthlyMap.set(monthKey, mEntry);

      const yEntry = yearlyMap.get(yearKey) ?? { label: yearKey, revenue: 0, orders: 0 };
      yEntry.revenue += o.totalAmount;
      yEntry.orders += 1;
      yearlyMap.set(yearKey, yEntry);
    }

    // Status breakdown
    const statusMap = new Map<string, number>();
    for (const key of Object.keys(ORDER_STATUS_LABELS)) statusMap.set(key, 0);
    for (const o of allOrders) {
      statusMap.set(o.status, (statusMap.get(o.status) ?? 0) + 1);
    }
    const ordersByStatus = Array.from(statusMap.entries()).map(([status, value]) => ({
      status,
      label: ORDER_STATUS_LABELS[status] || status,
      count: value,
    }));

    // Top products & category revenue
    const validOrderIds = validOrders.map((o) => o.id);
    const items = validOrderIds.length
      ? await db.select().from(orderItems).where(inArray(orderItems.orderId, validOrderIds))
      : [];

    const allProducts = await db
      .select({ id: products.id, categoryName: categories.name })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id));
    const prodCatMap = new Map(allProducts.map((p) => [p.id, p.categoryName]));

    const prodStats = new Map<string, { name: string; quantity: number; revenue: number }>();
    const catStats = new Map<string, { category: string; revenue: number; quantity: number }>();

    for (const it of items) {
      const ps = prodStats.get(it.productName) ?? { name: it.productName, quantity: 0, revenue: 0 };
      ps.quantity += it.quantity;
      ps.revenue += it.totalPrice;
      prodStats.set(it.productName, ps);

      const catName = (it.productId && prodCatMap.get(it.productId)) || 'Khác';
      const cs = catStats.get(catName) ?? { category: catName, revenue: 0, quantity: 0 };
      cs.revenue += it.totalPrice;
      cs.quantity += it.quantity;
      catStats.set(catName, cs);
    }

    const topProducts = Array.from(prodStats.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 8);
    const revenueByCategory = Array.from(catStats.values()).sort((a, b) => b.revenue - a.revenue);

    // Owner profit estimate (ingredient import spend vs revenue)
    const estimatedCost = Math.round(totalRevenue * 0.42);
    const estimatedProfit = totalRevenue - estimatedCost;

    res.json({
      summary: {
        totalRevenue,
        completedRevenue,
        estimatedProfit,
        totalOrders: allOrders.length,
        processingOrders: processingOrders.length,
        completedOrders: completedOrders.length,
        cancelledOrders: allOrders.filter((o) => o.status === 'cancelled').length,
        totalCustomers: customerCountRow?.value ?? 0,
        activeProducts: activeProductRow?.value ?? 0,
        lowStockCount: lowStockIngredients.length,
      },
      revenueByDay: Array.from(dailyMap.values()),
      revenueByMonth: Array.from(monthlyMap.values()),
      revenueByYear: Array.from(yearlyMap.values()),
      ordersByStatus,
      topProducts,
      revenueByCategory,
      lowStockIngredients,
      recentOrders: allOrders.slice(-8).reverse(),
    });
  } catch (err) {
    console.error('Analytics error:', err);
    res.status(500).json({ error: 'Không thể tải dữ liệu thống kê.' });
  }
});

// ======================== PRODUCTS MANAGEMENT ========================

router.get('/products', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const search = String(req.query.search || '').trim();
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize) || 5));

    const conditions = [];
    if (categoryId && !Number.isNaN(categoryId)) {
      conditions.push(eq(products.categoryId, categoryId));
    }
    if (search) {
      const q = `%${search}%`;
      conditions.push(or(ilike(products.name, q), ilike(products.shortDescription, q))!);
    }

    const whereClause = conditions.length ? and(...conditions) : undefined;
    const [totalRow] = await db.select({ value: count() }).from(products).where(whereClause);
    const total = totalRow?.value ?? 0;

    const rows = await db
      .select({
        id: products.id,
        categoryId: products.categoryId,
        categoryName: categories.name,
        name: products.name,
        shortDescription: products.shortDescription,
        description: products.description,
        imageUrl: products.imageUrl,
        basePrice: products.basePrice,
        discountPercent: products.discountPercent,
        prepTimeMinutes: products.prepTimeMinutes,
        isActive: products.isActive,
        isFeatured: products.isFeatured,
        soldCount: products.soldCount,
        createdAt: products.createdAt,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(whereClause)
      .orderBy(asc(products.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    const ids = rows.map((r) => r.id);
    const sizesList = ids.length ? await db.select().from(productSizes).where(inArray(productSizes.productId, ids)) : [];
    const recipeList = ids.length
      ? await db
          .select({
            id: productIngredients.id,
            productId: productIngredients.productId,
            ingredientId: productIngredients.ingredientId,
            quantityRequired: productIngredients.quantityRequired,
            ingredientName: ingredients.name,
            unit: ingredients.unit,
          })
          .from(productIngredients)
          .innerJoin(ingredients, eq(productIngredients.ingredientId, ingredients.id))
          .where(inArray(productIngredients.productId, ids))
      : [];

    const sizeMap = new Map<number, typeof sizesList>();
    for (const s of sizesList) {
      const arr = sizeMap.get(s.productId) ?? [];
      arr.push(s);
      sizeMap.set(s.productId, arr);
    }

    const recipeMap = new Map<number, typeof recipeList>();
    for (const r of recipeList) {
      const arr = recipeMap.get(r.productId) ?? [];
      arr.push(r);
      recipeMap.set(r.productId, arr);
    }

    res.json({
      items: rows.map((p) => ({
        ...p,
        sizes: sizeMap.get(p.id) ?? [],
        recipe: recipeMap.get(p.id) ?? [],
      })),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  } catch (err) {
    console.error('Admin products list error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách món ăn.' });
  }
});

router.post('/products', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const {
      categoryId,
      name,
      shortDescription = '',
      description = '',
      imageUrl = '',
      basePrice,
      discountPercent = 0,
      prepTimeMinutes = 15,
      isActive = true,
      isFeatured = false,
      sizes,
    } = req.body ?? {};

    if (!name?.trim() || !categoryId || Number(basePrice) <= 0) {
      return res.status(400).json({ error: 'Vui lòng nhập tên món ăn, danh mục và giá bán hợp lệ.' });
    }

    const [created] = await db
      .insert(products)
      .values({
        categoryId: Number(categoryId),
        name: String(name).trim(),
        shortDescription: String(shortDescription).trim(),
        description: String(description || shortDescription).trim(),
        imageUrl: String(imageUrl).trim(),
        basePrice: Number(basePrice),
        discountPercent: Math.min(90, Math.max(0, Number(discountPercent) || 0)),
        prepTimeMinutes: Math.max(1, Number(prepTimeMinutes) || 15),
        isActive: Boolean(isActive),
        isFeatured: Boolean(isFeatured),
      })
      .returning();

    const parsedSizes =
      Array.isArray(sizes) && sizes.length > 0
        ? sizes
        : [
            { sizeName: 'Nhỏ', price: Number(basePrice), isDefault: true },
            { sizeName: 'Vừa', price: Number(basePrice) + 10000, isDefault: false },
            { sizeName: 'Lớn', price: Number(basePrice) + 20000, isDefault: false },
          ];

    await db.insert(productSizes).values(
      parsedSizes.map((s: { sizeName: string; price: number; isDefault?: boolean }) => ({
        productId: created.id,
        sizeName: String(s.sizeName),
        priceDelta: Number(s.price) - Number(basePrice),
        price: Number(s.price),
        isDefault: Boolean(s.isDefault),
      }))
    );

    await logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.roleCode,
      action: 'PRODUCT_CREATE',
      entityType: 'product',
      entityId: created.id,
      details: `Thêm món ăn: ${created.name}`,
    });

    res.status(201).json(created);
  } catch (err) {
    console.error('Create product error:', err);
    res.status(500).json({ error: 'Không thể thêm món ăn mới.' });
  }
});

router.put('/products/:id', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã món ăn không hợp lệ.' });
    const {
      categoryId,
      name,
      shortDescription,
      description,
      imageUrl,
      basePrice,
      discountPercent,
      prepTimeMinutes,
      isActive,
      isFeatured,
      sizes,
    } = req.body ?? {};

    if (!name?.trim() || !categoryId || Number(basePrice) <= 0) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ thông tin món ăn hợp lệ.' });
    }

    const [updated] = await db
      .update(products)
      .set({
        categoryId: Number(categoryId),
        name: String(name).trim(),
        shortDescription: String(shortDescription ?? '').trim(),
        description: String(description ?? shortDescription ?? '').trim(),
        imageUrl: String(imageUrl ?? '').trim(),
        basePrice: Number(basePrice),
        discountPercent: Math.min(90, Math.max(0, Number(discountPercent) || 0)),
        prepTimeMinutes: Math.max(1, Number(prepTimeMinutes) || 15),
        isActive: Boolean(isActive),
        isFeatured: Boolean(isFeatured),
        updatedAt: new Date(),
      })
      .where(eq(products.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Không tìm thấy món ăn.' });

    if (Array.isArray(sizes) && sizes.length > 0) {
      await db.delete(productSizes).where(eq(productSizes.productId, id));
      await db.insert(productSizes).values(
        sizes.map((s: { sizeName: string; price: number; isDefault?: boolean }) => ({
          productId: id,
          sizeName: String(s.sizeName),
          priceDelta: Number(s.price) - Number(basePrice),
          price: Number(s.price),
          isDefault: Boolean(s.isDefault),
        }))
      );
    }

    await logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.roleCode,
      action: 'PRODUCT_UPDATE',
      entityType: 'product',
      entityId: id,
      details: `Cập nhật món ăn: ${updated.name}`,
    });

    res.json(updated);
  } catch (err) {
    console.error('Update product error:', err);
    res.status(500).json({ error: 'Không thể cập nhật món ăn.' });
  }
});

router.put('/products/:id/ingredients', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const productId = parsePositiveInt(req.params.id);
    if (!productId) return res.status(400).json({ error: 'Mã món ăn không hợp lệ.' });
    const [existingProd] = await db.select({ id: products.id }).from(products).where(eq(products.id, productId)).limit(1);
    if (!existingProd) return res.status(404).json({ error: 'Không tìm thấy món ăn.' });

    const { items } = req.body ?? {};
    if (!Array.isArray(items)) return res.status(400).json({ error: 'Dữ liệu định mức không hợp lệ.' });

    // Deduplicate by ingredientId
    const dedup = new Map<number, number>();
    for (const i of items as { ingredientId: unknown; quantityRequired: unknown }[]) {
      const ingId = parsePositiveInt(i.ingredientId);
      const qty = Number(i.quantityRequired);
      if (ingId && Number.isFinite(qty) && qty > 0) {
        dedup.set(ingId, qty);
      }
    }

    await db.delete(productIngredients).where(eq(productIngredients.productId, productId));
    if (dedup.size > 0) {
      await db.insert(productIngredients).values(
        Array.from(dedup.entries()).map(([ingredientId, quantityRequired]) => ({
          productId,
          ingredientId,
          quantityRequired,
        }))
      );
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Update product recipe error:', err);
    res.status(500).json({ error: 'Không thể lưu định mức nguyên liệu.' });
  }
});

router.delete('/products/:id', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã món ăn không hợp lệ.' });
    const [deleted] = await db.delete(products).where(eq(products.id, id)).returning();
    if (!deleted) return res.status(404).json({ error: 'Không tìm thấy món ăn.' });

    await logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.roleCode,
      action: 'PRODUCT_DELETE',
      entityType: 'product',
      entityId: id,
      details: `Xóa món ăn: ${deleted.name}`,
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Delete product error:', err);
    res.status(500).json({ error: 'Không thể xóa món ăn.' });
  }
});

// ======================== CATEGORIES MANAGEMENT ========================

router.get('/categories', ADMIN_AND_OWNER, async (_req, res) => {
  try {
    const cats = await db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id));
    const prodCounts = await db
      .select({ categoryId: products.categoryId, count: count() })
      .from(products)
      .groupBy(products.categoryId);
    const countMap = new Map(prodCounts.map((c) => [c.categoryId, c.count]));
    res.json(cats.map((c) => ({ ...c, productCount: countMap.get(c.id) ?? 0 })));
  } catch (err) {
    res.status(500).json({ error: 'Không thể tải danh sách danh mục.' });
  }
});

router.post('/categories', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const { name, section = 'main', description = '', imageUrl = '', isActive = true, sortOrder = 0 } = req.body ?? {};
    if (!name?.trim()) return res.status(400).json({ error: 'Tên danh mục không được để trống.' });

    const slug = slugifyVietnamese(String(name).trim());
    const [created] = await db
      .insert(categories)
      .values({
        name: String(name).trim(),
        slug,
        section: ['main', 'dessert', 'drink'].includes(section) ? section : 'main',
        description: String(description).trim(),
        imageUrl: String(imageUrl).trim(),
        isActive: Boolean(isActive),
        sortOrder: Number(sortOrder) || 0,
      })
      .returning();

    await logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.roleCode,
      action: 'CATEGORY_CREATE',
      entityType: 'category',
      entityId: created.id,
      details: `Thêm danh mục: ${created.name}`,
    });

    res.status(201).json(created);
  } catch (err) {
    console.error('Create category error:', err);
    res.status(400).json({ error: 'Tên danh mục đã tồn tại hoặc không hợp lệ.' });
  }
});

router.put('/categories/:id', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã danh mục không hợp lệ.' });
    const { name, section, description, imageUrl, isActive, sortOrder } = req.body ?? {};
    if (!name?.trim()) return res.status(400).json({ error: 'Tên danh mục không được để trống.' });

    const [updated] = await db
      .update(categories)
      .set({
        name: String(name).trim(),
        slug: slugifyVietnamese(String(name).trim()),
        section: ['main', 'dessert', 'drink'].includes(section) ? section : 'main',
        description: String(description ?? '').trim(),
        imageUrl: String(imageUrl ?? '').trim(),
        isActive: Boolean(isActive),
        sortOrder: Number(sortOrder) || 0,
      })
      .where(eq(categories.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Không tìm thấy danh mục.' });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: 'Không thể cập nhật danh mục (tên có thể đã bị trùng).' });
  }
});

router.delete('/categories/:id', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã danh mục không hợp lệ.' });
    const [related] = await db.select({ value: count() }).from(products).where(eq(products.categoryId, id));
    if ((related?.value ?? 0) > 0) {
      return res.status(400).json({
        error: `Không thể xóa danh mục đang có ${related.value} món ăn liên quan. Hãy chuyển hoặc xóa món ăn trước.`,
      });
    }

    const [deleted] = await db.delete(categories).where(eq(categories.id, id)).returning();
    if (!deleted) return res.status(404).json({ error: 'Không tìm thấy danh mục.' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Không thể xóa danh mục.' });
  }
});

// ======================== ORDERS MANAGEMENT (STAFF + ADMIN + OWNER) ========================

router.get('/orders', STAFF_AND_ABOVE, async (req: AuthRequest, res: Response) => {
  try {
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim();
    const date = String(req.query.date || '').trim();

    const conditions = [];
    if (status && status !== 'all') {
      conditions.push(eq(orders.status, status));
    }
    if (search) {
      const q = `%${search}%`;
      conditions.push(or(ilike(orders.orderCode, q), ilike(orders.recipientName, q), ilike(orders.recipientPhone, q))!);
    }
    if (date) {
      const dStart = parseValidDate(`${date}T00:00:00.000Z`);
      const dEnd = parseValidDate(`${date}T23:59:59.999Z`);
      if (!dStart || !dEnd) {
        return res.status(400).json({ error: 'Định dạng ngày lọc không hợp lệ (YYYY-MM-DD).' });
      }
      conditions.push(and(gte(orders.createdAt, dStart), lte(orders.createdAt, dEnd))!);
    }

    const rows = await db
      .select()
      .from(orders)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(orders.createdAt));

    const ids = rows.map((r) => r.id);
    const allItems = ids.length ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ids)) : [];
    const itemsMap = new Map<number, typeof allItems>();
    for (const it of allItems) {
      const list = itemsMap.get(it.orderId) ?? [];
      list.push(it);
      itemsMap.set(it.orderId, list);
    }

    res.json(rows.map((o) => ({ ...o, items: itemsMap.get(o.id) ?? [] })));
  } catch (err) {
    console.error('Admin orders error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách đơn hàng.' });
  }
});

router.patch('/orders/:id/status', STAFF_AND_ABOVE, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã đơn hàng không hợp lệ.' });
    const { status: nextStatus, note = '' } = req.body ?? {};
    if (!nextStatus || !ORDER_STATUS_LABELS[nextStatus]) {
      return res.status(400).json({ error: 'Trạng thái đơn hàng không hợp lệ.' });
    }

    const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });

    if (!isValidTransition(order.status, nextStatus)) {
      return res.status(400).json({
        error: `Không thể chuyển trạng thái từ "${ORDER_STATUS_LABELS[order.status]}" sang "${ORDER_STATUS_LABELS[nextStatus]}".`,
      });
    }

    const history = [
      ...(order.statusHistory ?? []),
      {
        status: nextStatus,
        timestamp: new Date().toISOString(),
        actor: `${req.authUser!.fullName} (${req.authUser!.roleName})`,
        note: String(note || `Cập nhật sang ${ORDER_STATUS_LABELS[nextStatus]}`),
      },
    ];

    let paymentStatus = order.paymentStatus;
    if (nextStatus === 'completed' && order.paymentMethod === 'cod') {
      paymentStatus = 'paid';
      await db
        .update(payments)
        .set({ status: 'paid', paidAt: new Date(), note: 'Đã thu tiền mặt COD khi hoàn thành giao hàng' })
        .where(eq(payments.orderId, id));
    } else if (nextStatus === 'cancelled' && order.paymentStatus === 'paid') {
      paymentStatus = 'refunded';
      await db
        .update(payments)
        .set({ status: 'refunded', refundedAt: new Date(), note: 'Ghi nhận hoàn tiền do hủy đơn' })
        .where(eq(payments.orderId, id));
    }

    const [updated] = await db
      .update(orders)
      .set({
        status: nextStatus,
        paymentStatus,
        statusHistory: history,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, id))
      .returning();

    // Deduct ingredient stock atomically ONCE when order is confirmed or completed
    if (['confirmed', 'completed'].includes(nextStatus)) {
      await deductInventoryForOrder(id, req.authUser!.id);
    }

    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id));

    // Notify active kitchen staff when an online order is newly confirmed
    if (nextStatus === 'confirmed' && order.status !== 'confirmed') {
      const [kitchenRole] = await db.select().from(roles).where(eq(roles.code, 'kitchen')).limit(1);
      if (kitchenRole) {
        const kitchenUsers = await db
          .select()
          .from(users)
          .where(and(eq(users.roleId, kitchenRole.id), eq(users.isActive, true)));
        const dishList = items.map((i) => `${i.productName} (${i.sizeName}) ×${i.quantity}`).join(', ');
        for (const ku of kitchenUsers) {
          await createNotification({
            userId: ku.id,
            title: `Đơn bếp mới #${order.orderCode}`,
            message: dishList || 'Có đơn hàng mới đã xác nhận, chờ chế biến.',
            type: 'order',
            linkUrl: '/kitchen',
          });
        }
      }
    }

    // Notify customer immediately
    if (order.userId) {
      await createNotification({
        userId: order.userId,
        title: `Đơn hàng #${order.orderCode}: ${ORDER_STATUS_LABELS[nextStatus]}`,
        message: note
          ? String(note)
          : `Đơn hàng của bạn vừa được cập nhật sang trạng thái "${ORDER_STATUS_LABELS[nextStatus]}".`,
        type: 'order',
        linkUrl: `/track/${order.orderCode}`,
      });
    }

    await logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.roleCode,
      action: 'ORDER_STATUS_UPDATE',
      entityType: 'order',
      entityId: id,
      details: `${order.orderCode}: ${ORDER_STATUS_LABELS[order.status]} -> ${ORDER_STATUS_LABELS[nextStatus]}`,
    });

    res.json({ ...updated, items });
  } catch (err) {
    console.error('Order status update error:', err);
    res.status(500).json({ error: 'Không thể cập nhật trạng thái đơn hàng.' });
  }
});

// ======================== CUSTOMERS MANAGEMENT ========================

router.get('/customers', STAFF_AND_ABOVE, async (req: AuthRequest, res: Response) => {
  try {
    const search = String(req.query.search || '').trim();
    const [customerRole] = await db.select().from(roles).where(eq(roles.code, 'customer')).limit(1);
    if (!customerRole) return res.json([]);

    const conditions = [eq(users.roleId, customerRole.id)];
    if (search) {
      const q = `%${search}%`;
      conditions.push(or(ilike(users.fullName, q), ilike(users.phone, q), ilike(users.email, q))!);
    }

    const list = await db.select().from(users).where(and(...conditions)).orderBy(desc(users.createdAt));
    const userIds = list.map((u) => u.id);

    const userOrders = userIds.length
      ? await db.select().from(orders).where(inArray(orders.userId, userIds))
      : [];
    const userAddresses = userIds.length
      ? await db.select().from(addresses).where(inArray(addresses.userId, userIds))
      : [];

    const statsMap = new Map<number, { orderCount: number; totalSpent: number }>();
    for (const o of userOrders) {
      if (!o.userId) continue;
      const cur = statsMap.get(o.userId) ?? { orderCount: 0, totalSpent: 0 };
      cur.orderCount += 1;
      if (o.status !== 'cancelled') cur.totalSpent += o.totalAmount;
      statsMap.set(o.userId, cur);
    }

    const addrMap = new Map<number, typeof userAddresses>();
    for (const a of userAddresses) {
      const arr = addrMap.get(a.userId) ?? [];
      arr.push(a);
      addrMap.set(a.userId, arr);
    }

    res.json(
      list.map((u) => ({
        id: u.id,
        username: u.username,
        email: u.email,
        fullName: u.fullName,
        phone: u.phone,
        isActive: u.isActive,
        createdAt: u.createdAt,
        orderCount: statsMap.get(u.id)?.orderCount ?? 0,
        totalSpent: statsMap.get(u.id)?.totalSpent ?? 0,
        addresses: addrMap.get(u.id) ?? [],
      }))
    );
  } catch (err) {
    console.error('Get customers error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách khách hàng.' });
  }
});

router.post('/customers', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const { fullName, email, phone = '', password = 'QuadBite@123' } = req.body ?? {};
    if (!fullName?.trim() || !email?.trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập họ tên và email khách hàng.' });
    }
    const [customerRole] = await db.select().from(roles).where(eq(roles.code, 'customer')).limit(1);
    const cleanEmail = String(email).trim().toLowerCase();
    const username = `${cleanEmail.split('@')[0].replace(/[^a-z0-9]/g, '')}_${crypto.randomInt(10, 99)}`;
    const passwordHash = await bcrypt.hash(String(password), 10);

    const [created] = await db
      .insert(users)
      .values({
        uid: `local-${crypto.randomUUID()}`,
        username,
        email: cleanEmail,
        passwordHash,
        fullName: String(fullName).trim(),
        phone: String(phone).trim(),
        roleId: customerRole.id,
        isActive: true,
      })
      .returning();

    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: 'Email khách hàng đã tồn tại.' });
  }
});

router.put('/customers/:id', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã khách hàng không hợp lệ.' });
    const [customerRole] = await db.select().from(roles).where(eq(roles.code, 'customer')).limit(1);
    if (!customerRole) return res.status(500).json({ error: 'Không tìm thấy cấu hình vai trò khách hàng.' });

    const { fullName, phone, email, isActive } = req.body ?? {};
    if (email !== undefined && !isValidEmail(String(email).trim())) {
      return res.status(400).json({ error: 'Email khách hàng không hợp lệ.' });
    }

    const [updated] = await db
      .update(users)
      .set({
        ...(fullName !== undefined ? { fullName: String(fullName).trim() } : {}),
        ...(phone !== undefined ? { phone: String(phone).trim() } : {}),
        ...(email !== undefined ? { email: String(email).trim().toLowerCase() } : {}),
        ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, id), eq(users.roleId, customerRole.id)))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Không tìm thấy tài khoản khách hàng.' });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: 'Không thể cập nhật thông tin khách hàng (email có thể đã tồn tại).' });
  }
});

router.get('/customers/:id/orders', STAFF_AND_ABOVE, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã khách hàng không hợp lệ.' });
    const rows = await db.select().from(orders).where(eq(orders.userId, id)).orderBy(desc(orders.createdAt));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Không thể tải lịch sử mua hàng.' });
  }
});

// ======================== STAFF & ACCOUNTS MANAGEMENT ========================

router.get('/roles', ADMIN_AND_OWNER, async (_req, res) => {
  try {
    const rows = await db.select().from(roles).orderBy(asc(roles.id));
    res.json(rows);
  } catch (err) {
    console.error('Get roles error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách vai trò.' });
  }
});

router.put('/roles/:id', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã vai trò không hợp lệ.' });
    const { name, description, permissions } = req.body ?? {};
    const [existing] = await db.select().from(roles).where(eq(roles.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy vai trò.' });
    if (existing.code === 'owner' && req.authUser!.roleCode !== 'owner') {
      return res.status(403).json({ error: 'Chỉ Chủ cửa hàng mới được chỉnh sửa quyền Chủ cửa hàng.' });
    }

    const cleanPerms = Array.isArray(permissions)
      ? Array.from(new Set(permissions.map((p) => String(p).trim()).filter(Boolean)))
      : existing.permissions ?? [];

    const [updated] = await db
      .update(roles)
      .set({
        ...(name ? { name: String(name).trim() } : {}),
        ...(description !== undefined ? { description: String(description).trim() } : {}),
        permissions: cleanPerms,
      })
      .where(eq(roles.id, id))
      .returning();

    await logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.roleCode,
      action: 'ROLE_PERMISSIONS_UPDATE',
      entityType: 'role',
      entityId: id,
      details: `Cập nhật phân quyền vai trò ${existing.name} (${cleanPerms.length} quyền)`,
    });

    res.json(updated);
  } catch (err) {
    console.error('Update role permissions error:', err);
    res.status(500).json({ error: 'Không thể cập nhật phân quyền vai trò.' });
  }
});

router.get('/staff', ADMIN_AND_OWNER, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        fullName: users.fullName,
        phone: users.phone,
        isActive: users.isActive,
        roleId: users.roleId,
        roleCode: roles.code,
        roleName: roles.name,
        createdAt: users.createdAt,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(inArray(roles.code, ['staff', 'kitchen', 'admin', 'owner']))
      .orderBy(asc(users.id));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Không thể tải danh sách nhân viên.' });
  }
});

router.post('/staff', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const { username, email, password, fullName, phone = '', roleCode = 'staff' } = req.body ?? {};
    if (!username?.trim() || !email?.trim() || !password || !fullName?.trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ tên đăng nhập, email, mật khẩu và họ tên.' });
    }
    if (roleCode === 'owner' && req.authUser!.roleCode !== 'owner') {
      return res.status(403).json({ error: 'Chỉ Chủ cửa hàng mới có quyền tạo tài khoản Chủ cửa hàng.' });
    }
    const [targetRole] = await db.select().from(roles).where(eq(roles.code, roleCode)).limit(1);
    if (!targetRole) return res.status(400).json({ error: 'Vai trò không hợp lệ.' });

    const passwordHash = await bcrypt.hash(String(password), 10);
    const [created] = await db
      .insert(users)
      .values({
        uid: `local-${crypto.randomUUID()}`,
        username: String(username).trim().toLowerCase(),
        email: String(email).trim().toLowerCase(),
        passwordHash,
        fullName: String(fullName).trim(),
        phone: String(phone).trim(),
        roleId: targetRole.id,
        isActive: true,
      })
      .returning();

    await logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.roleCode,
      action: 'STAFF_CREATE',
      entityType: 'user',
      entityId: created.id,
      details: `Tạo tài khoản ${created.username} (${targetRole.name})`,
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: 'Tên đăng nhập hoặc email đã tồn tại.' });
  }
});

router.put('/staff/:id', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã tài khoản không hợp lệ.' });
    const { fullName, email, phone, password, roleCode, isActive } = req.body ?? {};

    const [target] = await db
      .select({ id: users.id, roleCode: roles.code })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(users.id, id))
      .limit(1);
    if (!target) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });

    if (target.roleCode === 'owner' && req.authUser!.roleCode !== 'owner') {
      return res.status(403).json({ error: 'Chỉ Chủ cửa hàng mới có quyền chỉnh sửa tài khoản Chủ cửa hàng.' });
    }
    if (id === req.authUser!.id) {
      if (isActive === false) {
        return res.status(400).json({ error: 'Không thể tự khóa tài khoản đang đăng nhập.' });
      }
      if (roleCode && roleCode !== target.roleCode) {
        return res.status(400).json({ error: 'Không thể tự thay đổi vai trò của tài khoản đang đăng nhập.' });
      }
    }

    const updateData: Record<string, unknown> = { updatedAt: new Date() };
    if (fullName !== undefined) {
      if (!String(fullName).trim()) return res.status(400).json({ error: 'Họ tên không được để trống.' });
      updateData.fullName = String(fullName).trim();
    }
    if (email !== undefined) {
      const cleanEmail = String(email).trim().toLowerCase();
      if (!isValidEmail(cleanEmail)) return res.status(400).json({ error: 'Địa chỉ email không hợp lệ.' });
      updateData.email = cleanEmail;
    }
    if (phone !== undefined) updateData.phone = String(phone).trim();
    if (isActive !== undefined) updateData.isActive = Boolean(isActive);
    if (password !== undefined && String(password).length > 0) {
      if (String(password).length < 6) {
        return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
      }
      updateData.passwordHash = await bcrypt.hash(String(password), 10);
    }
    if (roleCode) {
      if (roleCode === 'owner' && req.authUser!.roleCode !== 'owner') {
        return res.status(403).json({ error: 'Chỉ Chủ cửa hàng mới được gán vai trò Chủ cửa hàng.' });
      }
      const [r] = await db.select().from(roles).where(eq(roles.code, roleCode)).limit(1);
      if (!r) return res.status(400).json({ error: 'Vai trò không hợp lệ.' });
      updateData.roleId = r.id;
    }

    const [updated] = await db.update(users).set(updateData).where(eq(users.id, id)).returning();
    if (!updated) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: 'Không thể cập nhật tài khoản (email có thể đã tồn tại).' });
  }
});

router.delete('/staff/:id', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã tài khoản không hợp lệ.' });
    if (id === req.authUser!.id) {
      return res.status(400).json({ error: 'Không thể tự khóa tài khoản đang đăng nhập.' });
    }
    const [target] = await db
      .select({ id: users.id, roleCode: roles.code })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(users.id, id))
      .limit(1);
    if (!target) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    if (target.roleCode === 'owner' && req.authUser!.roleCode !== 'owner') {
      return res.status(403).json({ error: 'Chỉ Chủ cửa hàng mới được khóa tài khoản Chủ cửa hàng.' });
    }

    await db.update(users).set({ isActive: false, updatedAt: new Date() }).where(eq(users.id, id));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Không thể khóa tài khoản nhân viên.' });
  }
});

router.get('/accounts', ADMIN_AND_OWNER, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        fullName: users.fullName,
        phone: users.phone,
        isActive: users.isActive,
        roleCode: roles.code,
        roleName: roles.name,
        createdAt: users.createdAt,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .orderBy(asc(users.id));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Không thể tải danh sách tài khoản.' });
  }
});

// ======================== PROMOTIONS MANAGEMENT ========================

router.get('/promotions', ADMIN_AND_OWNER, async (_req, res) => {
  try {
    const rows = await db.select().from(promotions).orderBy(desc(promotions.createdAt));
    res.json(rows);
  } catch (err) {
    console.error('Get promotions error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách khuyến mãi.' });
  }
});

router.post('/promotions', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const {
      code,
      name,
      description = '',
      discountType = 'percent',
      discountValue,
      minOrderAmount = 0,
      maxDiscountAmount = null,
      maxUses = null,
      startsAt,
      endsAt,
      isActive = true,
    } = req.body ?? {};

    const cleanType = discountType === 'fixed' ? 'fixed' : 'percent';
    const numVal = Number(discountValue);
    if (!code?.trim() || !name?.trim() || !Number.isFinite(numVal) || numVal <= 0) {
      return res.status(400).json({ error: 'Vui lòng nhập mã, tên chương trình và giá trị giảm hợp lệ.' });
    }
    if (cleanType === 'percent' && numVal > 100) {
      return res.status(400).json({ error: 'Phần trăm giảm giá không được vượt quá 100%.' });
    }
    const startDt = startsAt ? parseValidDate(startsAt) : new Date();
    const endDt = endsAt ? parseValidDate(endsAt) : new Date(Date.now() + 30 * 86400000);
    if (!startDt || !endDt) {
      return res.status(400).json({ error: 'Thời gian áp dụng khuyến mãi không hợp lệ.' });
    }
    if (endDt.getTime() < startDt.getTime()) {
      return res.status(400).json({ error: 'Ngày kết thúc khuyến mãi phải sau hoặc bằng ngày bắt đầu.' });
    }

    const [created] = await db
      .insert(promotions)
      .values({
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        description: String(description).trim(),
        discountType: cleanType,
        discountValue: Math.round(numVal),
        minOrderAmount: Math.max(0, Number(minOrderAmount) || 0),
        maxDiscountAmount: maxDiscountAmount ? Math.max(0, Number(maxDiscountAmount)) : null,
        maxUses: maxUses ? Math.max(1, Math.floor(Number(maxUses))) : null,
        startsAt: startDt,
        endsAt: endDt,
        isActive: Boolean(isActive),
      })
      .returning();

    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: 'Mã khuyến mãi đã tồn tại hoặc dữ liệu không hợp lệ.' });
  }
});

router.put('/promotions/:id', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã khuyến mãi không hợp lệ.' });
    const {
      code,
      name,
      description,
      discountType,
      discountValue,
      minOrderAmount,
      maxDiscountAmount,
      maxUses,
      startsAt,
      endsAt,
      isActive,
    } = req.body ?? {};

    const cleanType = discountType === 'fixed' ? 'fixed' : 'percent';
    const numVal = Number(discountValue);
    if (!code?.trim() || !name?.trim() || !Number.isFinite(numVal) || numVal <= 0) {
      return res.status(400).json({ error: 'Vui lòng nhập mã, tên chương trình và giá trị giảm hợp lệ.' });
    }
    if (cleanType === 'percent' && numVal > 100) {
      return res.status(400).json({ error: 'Phần trăm giảm giá không được vượt quá 100%.' });
    }
    const startDt = parseValidDate(startsAt);
    const endDt = parseValidDate(endsAt);
    if (!startDt || !endDt) {
      return res.status(400).json({ error: 'Ngày bắt đầu và ngày kết thúc không hợp lệ.' });
    }
    if (endDt.getTime() < startDt.getTime()) {
      return res.status(400).json({ error: 'Ngày kết thúc khuyến mãi phải sau hoặc bằng ngày bắt đầu.' });
    }

    const [updated] = await db
      .update(promotions)
      .set({
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        description: String(description ?? '').trim(),
        discountType: cleanType,
        discountValue: Math.round(numVal),
        minOrderAmount: Math.max(0, Number(minOrderAmount) || 0),
        maxDiscountAmount: maxDiscountAmount ? Math.max(0, Number(maxDiscountAmount)) : null,
        maxUses: maxUses ? Math.max(1, Math.floor(Number(maxUses))) : null,
        startsAt: startDt,
        endsAt: endDt,
        isActive: Boolean(isActive),
      })
      .where(eq(promotions.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Không tìm thấy khuyến mãi.' });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: 'Không thể cập nhật khuyến mãi.' });
  }
});

router.delete('/promotions/:id', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã khuyến mãi không hợp lệ.' });
    await db.delete(promotions).where(eq(promotions.id, id));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Không thể xóa mã khuyến mãi.' });
  }
});

// ======================== INVENTORY & INGREDIENTS ========================

router.get('/ingredients', ADMIN_AND_OWNER, async (_req, res) => {
  try {
    const rows = await db.select().from(ingredients).orderBy(asc(ingredients.id));
    res.json(rows);
  } catch (err) {
    console.error('Get ingredients error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách nguyên liệu.' });
  }
});

router.post('/ingredients', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const { code, name, unit = 'kg', stockQuantity = 0, minStockLevel = 5, importPrice = 0, expiryDate = '' } = req.body ?? {};
    if (!code?.trim() || !name?.trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập mã và tên nguyên liệu.' });
    }
    const [created] = await db
      .insert(ingredients)
      .values({
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        unit: String(unit).trim(),
        stockQuantity: Math.max(0, Number(stockQuantity) || 0),
        minStockLevel: Math.max(0, Number(minStockLevel) || 0),
        importPrice: Math.max(0, Number(importPrice) || 0),
        expiryDate: String(expiryDate).trim(),
      })
      .returning();

    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: 'Mã nguyên liệu đã tồn tại hoặc không hợp lệ.' });
  }
});

router.put('/ingredients/:id', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã nguyên liệu không hợp lệ.' });
    const { code, name, unit, stockQuantity, minStockLevel, importPrice, expiryDate } = req.body ?? {};
    if (!code?.trim() || !name?.trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập mã và tên nguyên liệu.' });
    }
    const [updated] = await db
      .update(ingredients)
      .set({
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        unit: String(unit || 'kg').trim(),
        stockQuantity: Math.max(0, Number(stockQuantity) || 0),
        minStockLevel: Math.max(0, Number(minStockLevel) || 0),
        importPrice: Math.max(0, Number(importPrice) || 0),
        expiryDate: String(expiryDate ?? '').trim(),
        updatedAt: new Date(),
      })
      .where(eq(ingredients.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Không tìm thấy nguyên liệu.' });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: 'Không thể cập nhật nguyên liệu.' });
  }
});

router.delete('/ingredients/:id', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã nguyên liệu không hợp lệ.' });
    await db.delete(ingredients).where(eq(ingredients.id, id));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Không thể xóa nguyên liệu.' });
  }
});

router.post('/ingredients/:id/transaction', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const ingredientId = parsePositiveInt(req.params.id);
    if (!ingredientId) return res.status(400).json({ error: 'Mã nguyên liệu không hợp lệ.' });
    const { type, quantity, unitCost = 0, note = '' } = req.body ?? {};
    const qty = Number(quantity);
    if (!['import', 'export'].includes(type) || !Number.isFinite(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Loại giao dịch (nhập/xuất) và số lượng phải hợp lệ (> 0).' });
    }

    const [ing] = await db.select().from(ingredients).where(eq(ingredients.id, ingredientId)).limit(1);
    if (!ing) return res.status(404).json({ error: 'Không tìm thấy nguyên liệu.' });

    if (type === 'export' && ing.stockQuantity < qty) {
      return res.status(400).json({ error: `Tồn kho hiện tại (${ing.stockQuantity} ${ing.unit}) không đủ để xuất.` });
    }

    const nextStock = Number((type === 'import' ? ing.stockQuantity + qty : ing.stockQuantity - qty).toFixed(3));
    const [updatedIng] = await db
      .update(ingredients)
      .set({
        stockQuantity: nextStock,
        ...(type === 'import' ? { lastImportDate: new Date(), ...(unitCost ? { importPrice: Number(unitCost) } : {}) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(ingredients.id, ingredientId))
      .returning();

    const [txn] = await db
      .insert(inventoryTransactions)
      .values({
        ingredientId,
        type,
        quantity: qty,
        unitCost: Number(unitCost) || ing.importPrice,
        note: String(note).trim(),
        createdBy: req.authUser!.id,
      })
      .returning();

    res.status(201).json({ ingredient: updatedIng, transaction: txn });
  } catch (err) {
    console.error('Inventory transaction error:', err);
    res.status(500).json({ error: 'Không thể ghi nhận giao dịch kho.' });
  }
});

router.get('/inventory/transactions', ADMIN_AND_OWNER, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: inventoryTransactions.id,
        ingredientId: inventoryTransactions.ingredientId,
        ingredientCode: ingredients.code,
        ingredientName: ingredients.name,
        unit: ingredients.unit,
        type: inventoryTransactions.type,
        quantity: inventoryTransactions.quantity,
        unitCost: inventoryTransactions.unitCost,
        note: inventoryTransactions.note,
        createdAt: inventoryTransactions.createdAt,
        actorName: users.fullName,
      })
      .from(inventoryTransactions)
      .innerJoin(ingredients, eq(inventoryTransactions.ingredientId, ingredients.id))
      .leftJoin(users, eq(inventoryTransactions.createdBy, users.id))
      .orderBy(desc(inventoryTransactions.createdAt))
      .limit(100);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Không thể tải lịch sử nhập xuất kho.' });
  }
});

// ======================== PAYMENTS MANAGEMENT ========================

router.get('/payments', ADMIN_AND_OWNER, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: payments.id,
        orderId: payments.orderId,
        orderCode: orders.orderCode,
        orderStatus: orders.status,
        recipientName: orders.recipientName,
        method: payments.method,
        amount: payments.amount,
        status: payments.status,
        transactionCode: payments.transactionCode,
        isSimulated: payments.isSimulated,
        paidAt: payments.paidAt,
        refundedAt: payments.refundedAt,
        note: payments.note,
        createdAt: payments.createdAt,
      })
      .from(payments)
      .innerJoin(orders, eq(payments.orderId, orders.id))
      .orderBy(desc(payments.createdAt));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Không thể tải danh sách thanh toán.' });
  }
});

router.patch('/payments/:id/status', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã giao dịch không hợp lệ.' });
    const { status, note = '' } = req.body ?? {};
    if (!['unpaid', 'pending', 'paid', 'refunded'].includes(status)) {
      return res.status(400).json({ error: 'Trạng thái thanh toán không hợp lệ.' });
    }
    const now = new Date();
    const [updated] = await db
      .update(payments)
      .set({
        status,
        ...(status === 'paid' ? { paidAt: now } : {}),
        ...(status === 'refunded' ? { refundedAt: now } : {}),
        ...(note ? { note: String(note).trim() } : {}),
      })
      .where(eq(payments.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Không tìm thấy giao dịch.' });

    await db.update(orders).set({ paymentStatus: status, updatedAt: now }).where(eq(orders.id, updated.orderId));

    await logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.roleCode,
      action: 'PAYMENT_STATUS_UPDATE',
      entityType: 'payment',
      entityId: id,
      details: `Giao dịch ${updated.transactionCode} -> ${status}`,
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Không thể cập nhật trạng thái thanh toán.' });
  }
});

// ======================== SETTINGS & ACTIVITY LOGS ========================

router.get('/settings', ADMIN_AND_OWNER, async (_req, res) => {
  try {
    res.json(await getSettingsMap());
  } catch (err) {
    console.error('Get settings error:', err);
    res.status(500).json({ error: 'Không thể tải cấu hình hệ thống.' });
  }
});

router.put('/settings', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const entries = Object.entries(req.body ?? {});
    for (const [key, value] of entries) {
      await db
        .insert(systemSettings)
        .values({ key, value: String(value), updatedAt: new Date() })
        .onConflictDoUpdate({
          target: systemSettings.key,
          set: { value: String(value), updatedAt: new Date() },
        });
    }
    await logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.roleCode,
      action: 'SETTINGS_UPDATE',
      entityType: 'system_settings',
      entityId: 'global',
      details: 'Cập nhật cấu hình hệ thống cửa hàng',
    });
    res.json(await getSettingsMap());
  } catch (err) {
    res.status(500).json({ error: 'Không thể lưu cài đặt hệ thống.' });
  }
});

router.get('/activity-logs', ADMIN_AND_OWNER, async (_req, res) => {
  try {
    const rows = await db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(100);
    res.json(rows);
  } catch (err) {
    console.error('Get activity logs error:', err);
    res.status(500).json({ error: 'Không thể tải nhật ký hoạt động.' });
  }
});

// ======================== COUNTER POS ORDER ENTRY (NHẬP ĐƠN TẠI QUẦY) ========================

router.get('/pos/menu', STAFF_AND_ABOVE, async (_req, res) => {
  try {
    const [catList, prodList, promoList] = await Promise.all([
      db.select().from(categories).where(eq(categories.isActive, true)).orderBy(asc(categories.sortOrder), asc(categories.id)),
      db
        .select({
          id: products.id,
          categoryId: products.categoryId,
          categoryName: categories.name,
          name: products.name,
          shortDescription: products.shortDescription,
          description: products.description,
          imageUrl: products.imageUrl,
          basePrice: products.basePrice,
          discountPercent: products.discountPercent,
          prepTimeMinutes: products.prepTimeMinutes,
          isActive: products.isActive,
          isFeatured: products.isFeatured,
          soldCount: products.soldCount,
        })
        .from(products)
        .innerJoin(categories, eq(products.categoryId, categories.id))
        .where(eq(products.isActive, true))
        .orderBy(asc(products.id)),
      db.select().from(promotions).where(eq(promotions.isActive, true)).orderBy(desc(promotions.createdAt)),
    ]);

    const ids = prodList.map((p) => p.id);
    const sizesList = ids.length ? await db.select().from(productSizes).where(inArray(productSizes.productId, ids)) : [];
    const sizeMap = new Map<number, typeof sizesList>();
    for (const s of sizesList) {
      const arr = sizeMap.get(s.productId) ?? [];
      arr.push(s);
      sizeMap.set(s.productId, arr);
    }

    res.json({
      categories: catList,
      products: prodList.map((p) => ({ ...p, sizes: sizeMap.get(p.id) ?? [] })),
      promotions: promoList,
    });
  } catch (err) {
    console.error('POS menu error:', err);
    res.status(500).json({ error: 'Không thể tải thực đơn tại quầy.' });
  }
});

router.post('/orders/pos', STAFF_AND_ABOVE, async (req: AuthRequest, res: Response) => {
  try {
    const {
      idempotencyKey,
      items,
      recipientName = 'Khách lẻ tại quầy',
      recipientPhone = '0000000000',
      serviceType = 'dine_in', // dine_in | takeaway
      tableNumber = '',
      customerNote = '',
      paymentMethod = 'cod',
      paymentStatus = 'paid',
      promotionCode = '',
    } = req.body ?? {};

    if (idempotencyKey) {
      const [existingPos] = await db
        .select()
        .from(orders)
        .where(eq(orders.idempotencyKey, String(idempotencyKey)))
        .limit(1);
      if (existingPos) {
        const existingItems = await db.select().from(orderItems).where(eq(orderItems.orderId, existingPos.id));
        return res.json({ ...existingPos, items: existingItems, deduplicated: true });
      }
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 món ăn để tạo đơn tại quầy.' });
    }
    if (!['cod', 'bank'].includes(paymentMethod)) {
      return res.status(400).json({ error: 'Phương thức thanh toán chỉ hỗ trợ Tiền mặt (COD) hoặc Chuyển khoản.' });
    }

    const parsedIds: number[] = [];
    for (const raw of items as { productId: unknown }[]) {
      const pid = parsePositiveInt(raw.productId);
      if (!pid) return res.status(400).json({ error: 'Mã món ăn trong giỏ POS không hợp lệ.' });
      parsedIds.push(pid);
    }
    const productIds = Array.from(new Set(parsedIds));
    const prodRows = await db.select().from(products).where(inArray(products.id, productIds));
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    const sizeRows = await db.select().from(productSizes).where(inArray(productSizes.productId, productIds));

    let subtotal = 0;
    const normalizedItems: {
      productId: number;
      productName: string;
      productImage: string;
      sizeName: string;
      quantity: number;
      unitPrice: number;
      totalPrice: number;
    }[] = [];

    for (const raw of items) {
      const pid = parsePositiveInt(raw.productId)!;
      const qty = Math.min(99, Math.max(1, Math.floor(Number(raw.quantity) || 1)));
      const sizeName = String(raw.sizeName || 'Nhỏ');
      const prod = prodMap.get(pid);
      if (!prod || !prod.isActive) {
        return res.status(400).json({ error: `Món ăn #${pid} hiện không khả dụng.` });
      }
      const matchedSize = sizeRows.find((s) => s.productId === pid && s.sizeName === sizeName);
      const rawPrice = matchedSize ? matchedSize.price : prod.basePrice;
      const unitPrice = prod.discountPercent > 0 ? Math.round(rawPrice * (1 - prod.discountPercent / 100)) : rawPrice;
      const totalPrice = unitPrice * qty;
      subtotal += totalPrice;
      normalizedItems.push({
        productId: prod.id,
        productName: prod.name,
        productImage: prod.imageUrl,
        sizeName: matchedSize ? matchedSize.sizeName : 'Nhỏ',
        quantity: qty,
        unitPrice,
        totalPrice,
      });
    }

    // Optional promotion (strict feedback if user entered an invalid/ineligible code)
    let discountAmount = 0;
    let appliedPromoId: number | null = null;
    let appliedPromoCode: string | null = null;
    if (promotionCode && String(promotionCode).trim()) {
      const code = String(promotionCode).trim().toUpperCase();
      const [promo] = await db.select().from(promotions).where(eq(promotions.code, code)).limit(1);
      const now = new Date();
      if (!promo || !promo.isActive) {
        return res.status(400).json({ error: `Mã khuyến mãi "${code}" không tồn tại hoặc đã ngừng áp dụng.` });
      }
      if (now < new Date(promo.startsAt) || now > new Date(promo.endsAt)) {
        return res.status(400).json({ error: `Mã khuyến mãi "${code}" chưa đến hạn hoặc đã hết hạn.` });
      }
      if (promo.maxUses && promo.usedCount >= promo.maxUses) {
        return res.status(400).json({ error: `Mã khuyến mãi "${code}" đã hết lượt sử dụng.` });
      }
      if (subtotal < promo.minOrderAmount) {
        return res.status(400).json({
          error: `Đơn tối thiểu ${promo.minOrderAmount.toLocaleString('vi-VN')}đ để dùng mã ${code}.`,
        });
      }
      discountAmount =
        promo.discountType === 'percent'
          ? Math.round((subtotal * promo.discountValue) / 100)
          : promo.discountValue;
      if (promo.maxDiscountAmount) discountAmount = Math.min(discountAmount, promo.maxDiscountAmount);
      discountAmount = Math.min(discountAmount, subtotal);
      appliedPromoId = promo.id;
      appliedPromoCode = promo.code;
    }

    const totalAmount = Math.max(0, subtotal - discountAmount);
    const orderCode = generateOrderCode();
    const cleanPayStatus = paymentStatus === 'paid' ? 'paid' : 'unpaid';
    const deliveryAddress =
      serviceType === 'takeaway'
        ? 'Mang về — Tại quầy QuadBite'
        : tableNumber
        ? `Ăn tại chỗ — Bàn ${String(tableNumber).trim()}`
        : 'Ăn tại chỗ — Tại quầy QuadBite';

    const [createdOrder] = await db
      .insert(orders)
      .values({
        orderCode,
        idempotencyKey: idempotencyKey ? String(idempotencyKey) : null,
        userId: null,
        orderChannel: 'counter',
        recipientName: String(recipientName).trim() || 'Khách lẻ tại quầy',
        recipientPhone: String(recipientPhone).trim() || 'Tại quầy',
        deliveryAddress,
        addressLabel: serviceType === 'takeaway' ? 'Mang về' : 'Tại quán',
        customerNote: String(customerNote || '').trim(),
        status: 'confirmed',
        subtotal,
        shippingFee: 0,
        discountAmount,
        totalAmount,
        promotionId: appliedPromoId,
        promotionCode: appliedPromoCode,
        paymentMethod,
        paymentStatus: cleanPayStatus,
        statusHistory: [
          {
            status: 'confirmed',
            timestamp: new Date().toISOString(),
            actor: `${req.authUser!.fullName} (${req.authUser!.roleName})`,
            note: `Tạo đơn trực tiếp tại quầy (${deliveryAddress}) và chuyển xuống bếp`,
          },
        ],
      })
      .returning();

    const createdItems = await db
      .insert(orderItems)
      .values(normalizedItems.map((it) => ({ orderId: createdOrder.id, ...it })))
      .returning();

    // Update sold counts
    for (const it of normalizedItems) {
      await db
        .update(products)
        .set({ soldCount: sql`${products.soldCount} + ${it.quantity}` })
        .where(eq(products.id, it.productId));
    }

    if (appliedPromoId) {
      await db
        .update(promotions)
        .set({ usedCount: sql`${promotions.usedCount} + 1` })
        .where(eq(promotions.id, appliedPromoId));
      await db.insert(promotionUsages).values({
        promotionId: appliedPromoId,
        userId: req.authUser!.id,
        orderId: createdOrder.id,
        discountApplied: discountAmount,
      });
    }

    await db.insert(payments).values({
      orderId: createdOrder.id,
      method: paymentMethod,
      amount: totalAmount,
      status: cleanPayStatus,
      transactionCode: `POS-${orderCode}`,
      isSimulated: false,
      paidAt: cleanPayStatus === 'paid' ? new Date() : null,
      note:
        paymentMethod === 'cod'
          ? 'Thu tiền mặt trực tiếp tại quầy'
          : 'Chuyển khoản ngân hàng tại quầy',
    });

    await deductInventoryForOrder(createdOrder.id, req.authUser!.id);

    // Notify active kitchen staff about the new counter order
    const [kitchenRole] = await db.select().from(roles).where(eq(roles.code, 'kitchen')).limit(1);
    if (kitchenRole) {
      const kitchenUsers = await db
        .select()
        .from(users)
        .where(and(eq(users.roleId, kitchenRole.id), eq(users.isActive, true)));
      for (const ku of kitchenUsers) {
        await createNotification({
          userId: ku.id,
          title: `Đơn bếp mới #${orderCode} (Tại quầy)`,
          message: `${normalizedItems.map((i) => `${i.productName} (${i.sizeName}) ×${i.quantity}`).join(', ')}`,
          type: 'order',
          linkUrl: '/kitchen',
        });
      }
    }

    await logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.roleCode,
      action: 'POS_ORDER_CREATE',
      entityType: 'order',
      entityId: createdOrder.id,
      details: `Tạo đơn tại quầy ${orderCode} — ${totalAmount.toLocaleString('vi-VN')}đ`,
    });

    res.status(201).json({ ...createdOrder, items: createdItems });
  } catch (err) {
    console.error('POS order error:', err);
    res.status(500).json({ error: 'Không thể tạo đơn hàng tại quầy.' });
  }
});

// ======================== ORDER RETURNS & EXCHANGES (XỬ LÝ ĐỔI TRẢ MÓN) ========================

router.get('/returns', STAFF_AND_ABOVE, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: orderReturns.id,
        returnCode: orderReturns.returnCode,
        orderId: orderReturns.orderId,
        orderCode: orders.orderCode,
        recipientName: orders.recipientName,
        recipientPhone: orders.recipientPhone,
        orderItemId: orderReturns.orderItemId,
        productName: orderReturns.productName,
        sizeName: orderReturns.sizeName,
        quantity: orderReturns.quantity,
        type: orderReturns.type,
        reason: orderReturns.reason,
        replacementProductName: orderReturns.replacementProductName,
        replacementSizeName: orderReturns.replacementSizeName,
        refundAmount: orderReturns.refundAmount,
        status: orderReturns.status,
        processedByName: orderReturns.processedByName,
        note: orderReturns.note,
        createdAt: orderReturns.createdAt,
      })
      .from(orderReturns)
      .innerJoin(orders, eq(orderReturns.orderId, orders.id))
      .orderBy(desc(orderReturns.createdAt));

    res.json(rows);
  } catch (err) {
    console.error('List returns error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách phiếu đổi trả món.' });
  }
});

router.post('/returns', STAFF_AND_ABOVE, async (req: AuthRequest, res: Response) => {
  try {
    const {
      orderId,
      orderItemId,
      quantity = 1,
      type = 'exchange',
      reason,
      replacementProductName = '',
      replacementSizeName = '',
      refundAmount,
      note = '',
    } = req.body ?? {};

    const parsedOrderId = parsePositiveInt(orderId);
    const parsedItemId = parsePositiveInt(orderItemId);
    if (!parsedOrderId || !parsedItemId || !reason?.trim()) {
      return res.status(400).json({ error: 'Vui lòng chọn đơn hàng, món cần đổi/trả và nhập lý do.' });
    }
    if (!['exchange', 'refund'].includes(type)) {
      return res.status(400).json({ error: 'Loại xử lý phải là Đổi món hoặc Trả món hoàn tiền.' });
    }

    const [order] = await db.select().from(orders).where(eq(orders.id, parsedOrderId)).limit(1);
    if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    if (['cancelled', 'pending'].includes(order.status)) {
      return res.status(400).json({
        error: 'Không thể tạo phiếu đổi trả cho đơn hàng đã hủy hoặc chưa được xác nhận.',
      });
    }

    const [item] = await db
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.id, parsedItemId), eq(orderItems.orderId, order.id)))
      .limit(1);
    if (!item) return res.status(404).json({ error: 'Không tìm thấy món ăn trong đơn hàng này.' });

    const reqQty = Math.floor(Number(quantity));
    if (!Number.isFinite(reqQty) || reqQty < 1) {
      return res.status(400).json({ error: 'Số lượng món đổi/trả phải tối thiểu là 1.' });
    }

    // Prevent returning more than ordered across multiple tickets for the same order item
    const existingReturns = await db
      .select({ quantity: orderReturns.quantity, status: orderReturns.status })
      .from(orderReturns)
      .where(eq(orderReturns.orderItemId, item.id));
    const alreadyReturned = existingReturns
      .filter((r) => r.status !== 'rejected')
      .reduce((sum, r) => sum + r.quantity, 0);
    const remainingQty = item.quantity - alreadyReturned;
    if (remainingQty <= 0) {
      return res.status(400).json({ error: 'Món này đã được xử lý đổi/trả hết số lượng đã đặt.' });
    }
    if (reqQty > remainingQty) {
      return res.status(400).json({
        error: `Số lượng đổi/trả (${reqQty}) vượt quá số lượng còn lại có thể xử lý (${remainingQty}).`,
      });
    }

    let computedRefund = 0;
    if (type === 'refund') {
      const rawRefund = refundAmount !== undefined && refundAmount !== '' ? Number(refundAmount) : item.unitPrice * reqQty;
      if (!Number.isFinite(rawRefund) || rawRefund < 0) {
        return res.status(400).json({ error: 'Số tiền hoàn lại không hợp lệ.' });
      }
      if (rawRefund > order.totalAmount) {
        return res.status(400).json({
          error: `Số tiền hoàn (${rawRefund.toLocaleString('vi-VN')}đ) không được vượt quá tổng giá trị đơn hàng (${order.totalAmount.toLocaleString('vi-VN')}đ).`,
        });
      }
      computedRefund = Math.round(rawRefund);
    }

    if (type === 'exchange' && !String(replacementProductName).trim()) {
      return res.status(400).json({ error: 'Vui lòng chọn hoặc nhập tên món đổi thay thế.' });
    }

    const now = new Date();
    const returnCode = `DT-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate()
    ).padStart(2, '0')}-${crypto.randomInt(1000, 9999)}`;

    const [created] = await db
      .insert(orderReturns)
      .values({
        returnCode,
        orderId: order.id,
        orderItemId: item.id,
        productName: item.productName,
        sizeName: item.sizeName,
        quantity: reqQty,
        type,
        reason: String(reason).trim(),
        replacementProductName: type === 'exchange' ? String(replacementProductName).trim() : '',
        replacementSizeName: type === 'exchange' ? String(replacementSizeName || item.sizeName).trim() : '',
        refundAmount: computedRefund,
        status: 'completed',
        processedBy: req.authUser!.id,
        processedByName: req.authUser!.fullName,
        note: String(note || '').trim(),
      })
      .returning();

    const summaryText =
      type === 'exchange'
        ? `Đổi ${reqQty}× ${item.productName} (${item.sizeName}) sang ${replacementProductName} (${replacementSizeName || item.sizeName}). Lý do: ${reason}`
        : `Trả ${reqQty}× ${item.productName} (${item.sizeName}) và hoàn ${computedRefund.toLocaleString('vi-VN')}đ. Lý do: ${reason}`;

    // Append to order status history
    const updatedHistory = [
      ...(order.statusHistory ?? []),
      {
        status: order.status,
        timestamp: now.toISOString(),
        actor: `${req.authUser!.fullName} (${req.authUser!.roleName})`,
        note: `[Phiếu ${returnCode}] ${summaryText}`,
      },
    ];

    await db
      .update(orders)
      .set({
        statusHistory: updatedHistory,
        ...(type === 'refund' && computedRefund >= order.totalAmount ? { paymentStatus: 'refunded' } : {}),
        updatedAt: now,
      })
      .where(eq(orders.id, order.id));

    if (type === 'refund' && computedRefund >= order.totalAmount) {
      await db
        .update(payments)
        .set({ status: 'refunded', refundedAt: now, note: `Hoàn tiền theo phiếu đổi trả ${returnCode}` })
        .where(eq(payments.orderId, order.id));
    }

    // Notify active kitchen staff when an exchange requires preparing a replacement dish
    if (type === 'exchange') {
      const [kitchenRole] = await db.select().from(roles).where(eq(roles.code, 'kitchen')).limit(1);
      if (kitchenRole) {
        const kitchenUsers = await db
          .select()
          .from(users)
          .where(and(eq(users.roleId, kitchenRole.id), eq(users.isActive, true)));
        for (const ku of kitchenUsers) {
          await createNotification({
            userId: ku.id,
            title: `Yêu cầu làm món đổi #${returnCode} (${order.orderCode})`,
            message: summaryText,
            type: 'order',
            linkUrl: '/kitchen',
          });
        }
      }
    }

    if (order.userId) {
      await createNotification({
        userId: order.userId,
        title: `Xử lý đổi trả #${returnCode} cho đơn ${order.orderCode}`,
        message: summaryText,
        type: 'order',
        linkUrl: `/track/${order.orderCode}`,
      });
    }

    await logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.roleCode,
      action: type === 'exchange' ? 'ORDER_EXCHANGE' : 'ORDER_REFUND_ITEM',
      entityType: 'order_return',
      entityId: created.id,
      details: `${returnCode} (${order.orderCode}): ${summaryText}`,
    });

    res.status(201).json(created);
  } catch (err) {
    console.error('Create return error:', err);
    res.status(500).json({ error: 'Không thể tạo phiếu xử lý đổi trả món.' });
  }
});

router.patch('/returns/:id/status', STAFF_AND_ABOVE, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã phiếu đổi trả không hợp lệ.' });
    const { status } = req.body ?? {};
    if (!['pending', 'approved', 'completed', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Trạng thái phiếu đổi trả không hợp lệ.' });
    }
    const [updated] = await db.update(orderReturns).set({ status }).where(eq(orderReturns.id, id)).returning();
    if (!updated) return res.status(404).json({ error: 'Không tìm thấy phiếu đổi trả.' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Không thể cập nhật trạng thái phiếu đổi trả.' });
  }
});

// ======================== KITCHEN PORTAL (NHÂN VIÊN BẾP) ========================

router.get('/kitchen/queue', KITCHEN_ACCESS, async (_req, res) => {
  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const activeOrders = await db
      .select()
      .from(orders)
      .where(
        or(
          inArray(orders.status, ['confirmed', 'preparing']),
          and(inArray(orders.status, ['delivering', 'completed']), gte(orders.updatedAt, todayStart))
        )
      )
      .orderBy(asc(orders.createdAt));

    const ids = activeOrders.map((o) => o.id);
    const items = ids.length ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ids)) : [];
    const itemsMap = new Map<number, typeof items>();
    for (const it of items) {
      const list = itemsMap.get(it.orderId) ?? [];
      list.push(it);
      itemsMap.set(it.orderId, list);
    }

    const enriched = activeOrders.map((o) => ({ ...o, items: itemsMap.get(o.id) ?? [] }));

    // Aggregate dishes that still need to be cooked (confirmed & preparing)
    const aggMap = new Map<
      string,
      { key: string; productName: string; sizeName: string; totalQuantity: number; orderCodes: string[] }
    >();
    let totalDishesPending = 0;

    for (const o of enriched) {
      if (!['confirmed', 'preparing'].includes(o.status)) continue;
      for (const it of o.items) {
        totalDishesPending += it.quantity;
        const key = `${it.productName}__${it.sizeName}`;
        const existing = aggMap.get(key) ?? {
          key,
          productName: it.productName,
          sizeName: it.sizeName,
          totalQuantity: 0,
          orderCodes: [],
        };
        existing.totalQuantity += it.quantity;
        if (!existing.orderCodes.includes(o.orderCode)) existing.orderCodes.push(o.orderCode);
        aggMap.set(key, existing);
      }
    }

    const waitingCount = enriched.filter((o) => o.status === 'confirmed').length;
    const preparingCount = enriched.filter((o) => o.status === 'preparing').length;
    const readyTodayCount = enriched.filter((o) => o.kitchenNotifiedAt !== null || o.status === 'delivering' || o.status === 'completed').length;

    res.json({
      summary: {
        waitingCount,
        preparingCount,
        readyTodayCount,
        totalDishesPending,
      },
      aggregatedItems: Array.from(aggMap.values()).sort((a, b) => b.totalQuantity - a.totalQuantity),
      orders: enriched,
    });
  } catch (err) {
    console.error('Kitchen queue error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách món cần làm cho bếp.' });
  }
});

router.patch('/kitchen/orders/:id/status', KITCHEN_ACCESS, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã đơn hàng không hợp lệ.' });
    const { status: nextStatus, note = '' } = req.body ?? {};
    if (!['preparing', 'delivering'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Bếp chỉ được cập nhật sang Đang chuẩn bị hoặc Hoàn tất chuyển giao.' });
    }

    const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    if (!isValidTransition(order.status, nextStatus)) {
      return res.status(400).json({
        error: `Không thể chuyển từ "${ORDER_STATUS_LABELS[order.status]}" sang "${ORDER_STATUS_LABELS[nextStatus]}".`,
      });
    }

    const now = new Date();
    const history = [
      ...(order.statusHistory ?? []),
      {
        status: nextStatus,
        timestamp: now.toISOString(),
        actor: `${req.authUser!.fullName} (Nhân viên bếp)`,
        note: String(note || (nextStatus === 'preparing' ? 'Bếp bắt đầu chế biến món' : 'Bếp đã chế biến xong món')),
      },
    ];

    const [updated] = await db
      .update(orders)
      .set({
        status: nextStatus,
        statusHistory: history,
        ...(nextStatus === 'delivering' ? { kitchenNotifiedAt: now } : {}),
        updatedAt: now,
      })
      .where(eq(orders.id, id))
      .returning();

    await deductInventoryForOrder(id, req.authUser!.id);

    if (order.userId) {
      await createNotification({
        userId: order.userId,
        title: `Đơn hàng #${order.orderCode}: ${ORDER_STATUS_LABELS[nextStatus]}`,
        message:
          nextStatus === 'preparing'
            ? 'Đầu bếp QuadBite đã bắt đầu chế biến món ăn của bạn.'
            : 'Món ăn của bạn đã chế biến xong và sẵn sàng bàn giao!',
        type: 'order',
        linkUrl: `/track/${order.orderCode}`,
      });
    }

    await logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.roleCode,
      action: 'KITCHEN_STATUS_UPDATE',
      entityType: 'order',
      entityId: id,
      details: `${order.orderCode}: ${ORDER_STATUS_LABELS[order.status]} -> ${ORDER_STATUS_LABELS[nextStatus]}`,
    });

    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id));
    res.json({ ...updated, items });
  } catch (err) {
    console.error('Kitchen status error:', err);
    res.status(500).json({ error: 'Không thể cập nhật trạng thái chế biến.' });
  }
});

router.post('/kitchen/orders/:id/notify-done', KITCHEN_ACCESS, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã đơn hàng không hợp lệ.' });
    const { note = '' } = req.body ?? {};
    const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    if (['pending', 'cancelled'].includes(order.status)) {
      return res.status(400).json({
        error: 'Không thể báo hoàn tất món cho đơn hàng chưa xác nhận hoặc đã bị hủy.',
      });
    }

    const now = new Date();
    const nextStatus = ['confirmed', 'preparing'].includes(order.status) ? 'delivering' : order.status;
    const kitchenMessage = String(note).trim() || 'Tất cả món ăn đã chế biến hoàn tất, sẵn sàng phục vụ / giao hàng.';

    const history = [
      ...(order.statusHistory ?? []),
      {
        status: nextStatus,
        timestamp: now.toISOString(),
        actor: `${req.authUser!.fullName} (Nhân viên bếp)`,
        note: `[Bếp báo hoàn tất] ${kitchenMessage}`,
      },
    ];

    const [updated] = await db
      .update(orders)
      .set({
        status: nextStatus,
        kitchenNotifiedAt: now,
        kitchenNote: kitchenMessage,
        statusHistory: history,
        updatedAt: now,
      })
      .where(eq(orders.id, id))
      .returning();

    await deductInventoryForOrder(id, req.authUser!.id);

    // 1. Notify customer
    if (order.userId) {
      await createNotification({
        userId: order.userId,
        title: `Món ăn đơn #${order.orderCode} đã chế biến hoàn tất`,
        message: kitchenMessage,
        type: 'order',
        linkUrl: `/track/${order.orderCode}`,
      });
    }

    // 2. Notify all active Counter Staff so they can serve/dispatch immediately
    const [staffRole] = await db.select().from(roles).where(eq(roles.code, 'staff')).limit(1);
    if (staffRole) {
      const counterStaff = await db
        .select()
        .from(users)
        .where(and(eq(users.roleId, staffRole.id), eq(users.isActive, true)));
      for (const st of counterStaff) {
        await createNotification({
          userId: st.id,
          title: `Bếp hoàn tất món — Đơn #${order.orderCode}`,
          message: `${order.orderChannel === 'counter' ? 'Đơn tại quầy' : 'Đơn giao hàng'} (${order.recipientName}): ${kitchenMessage}`,
          type: 'order',
          linkUrl: '/staff',
        });
      }
    }

    await logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.roleCode,
      action: 'KITCHEN_NOTIFY_DONE',
      entityType: 'order',
      entityId: id,
      details: `Bếp gửi thông báo hoàn tất đơn ${order.orderCode}: ${kitchenMessage}`,
    });

    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id));
    res.json({ ...updated, items });
  } catch (err) {
    console.error('Kitchen notify-done error:', err);
    res.status(500).json({ error: 'Không thể gửi thông báo hoàn tất món.' });
  }
});

// ======================== ORDER REPORTS (XEM BÁO CÁO ĐƠN HÀNG) ========================

router.get('/reports/orders', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const from = req.query.from ? String(req.query.from) : undefined;
    const to = req.query.to ? String(req.query.to) : undefined;
    const status = String(req.query.status || 'all');
    const paymentMethod = String(req.query.paymentMethod || 'all');
    const orderChannel = String(req.query.orderChannel || 'all');

    const conditions = [];
    if (from) {
      const fromDt = parseValidDate(`${from}T00:00:00.000Z`);
      if (!fromDt) return res.status(400).json({ error: 'Ngày bắt đầu báo cáo không hợp lệ.' });
      conditions.push(gte(orders.createdAt, fromDt));
    }
    if (to) {
      const toDt = parseValidDate(`${to}T23:59:59.999Z`);
      if (!toDt) return res.status(400).json({ error: 'Ngày kết thúc báo cáo không hợp lệ.' });
      conditions.push(lte(orders.createdAt, toDt));
    }
    if (status && status !== 'all') conditions.push(eq(orders.status, status));
    if (paymentMethod && paymentMethod !== 'all') conditions.push(eq(orders.paymentMethod, paymentMethod));
    if (orderChannel && orderChannel !== 'all') conditions.push(eq(orders.orderChannel, orderChannel));

    const orderRows = await db
      .select()
      .from(orders)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(orders.createdAt));

    const ids = orderRows.map((o) => o.id);
    const itemsList = ids.length ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ids)) : [];
    const returnsList = ids.length ? await db.select().from(orderReturns).where(inArray(orderReturns.orderId, ids)) : [];

    const itemsMap = new Map<number, typeof itemsList>();
    for (const it of itemsList) {
      const arr = itemsMap.get(it.orderId) ?? [];
      arr.push(it);
      itemsMap.set(it.orderId, arr);
    }

    const validOrders = orderRows.filter((o) => o.status !== 'cancelled');
    const totalRevenue = validOrders.reduce((s, o) => s + o.totalAmount, 0);
    const completedOrders = orderRows.filter((o) => o.status === 'completed').length;
    const cancelledOrders = orderRows.filter((o) => o.status === 'cancelled').length;
    const onlineOrders = orderRows.filter((o) => o.orderChannel !== 'counter').length;
    const counterOrders = orderRows.filter((o) => o.orderChannel === 'counter').length;

    const statusAcc = new Map<string, { status: string; label: string; count: number; revenue: number }>();
    for (const [k, label] of Object.entries(ORDER_STATUS_LABELS)) {
      statusAcc.set(k, { status: k, label, count: 0, revenue: 0 });
    }
    const paymentLabels: Record<string, string> = {
      cod: 'Tiền mặt / COD',
      bank: 'Chuyển khoản ngân hàng',
      ewallet: 'Ví điện tử',
    };
    const payAcc = new Map<string, { method: string; label: string; count: number; revenue: number }>();
    const channelAcc = new Map<string, { channel: string; label: string; count: number; revenue: number }>([
      ['online', { channel: 'online', label: 'Đặt trực tuyến (Online)', count: 0, revenue: 0 }],
      ['counter', { channel: 'counter', label: 'Đơn tại quầy (POS)', count: 0, revenue: 0 }],
    ]);

    for (const o of orderRows) {
      const sEntry = statusAcc.get(o.status) ?? { status: o.status, label: o.status, count: 0, revenue: 0 };
      sEntry.count += 1;
      if (o.status !== 'cancelled') sEntry.revenue += o.totalAmount;
      statusAcc.set(o.status, sEntry);

      const pEntry = payAcc.get(o.paymentMethod) ?? {
        method: o.paymentMethod,
        label: paymentLabels[o.paymentMethod] || o.paymentMethod,
        count: 0,
        revenue: 0,
      };
      pEntry.count += 1;
      if (o.status !== 'cancelled') pEntry.revenue += o.totalAmount;
      payAcc.set(o.paymentMethod, pEntry);

      const chKey = o.orderChannel === 'counter' ? 'counter' : 'online';
      const cEntry = channelAcc.get(chKey)!;
      cEntry.count += 1;
      if (o.status !== 'cancelled') cEntry.revenue += o.totalAmount;
    }

    res.json({
      summary: {
        totalOrders: orderRows.length,
        validOrders: validOrders.length,
        totalRevenue,
        avgOrderValue: validOrders.length ? Math.round(totalRevenue / validOrders.length) : 0,
        onlineOrders,
        counterOrders,
        completedOrders,
        cancelledOrders,
        cancelRate: orderRows.length ? Number(((cancelledOrders / orderRows.length) * 100).toFixed(1)) : 0,
        returnsCount: returnsList.length,
        totalRefunded: returnsList.reduce((s, r) => s + r.refundAmount, 0),
      },
      byStatus: Array.from(statusAcc.values()),
      byPayment: Array.from(payAcc.values()),
      byChannel: Array.from(channelAcc.values()),
      orders: orderRows.map((o) => ({ ...o, items: itemsMap.get(o.id) ?? [] })),
    });
  } catch (err) {
    console.error('Order report error:', err);
    res.status(500).json({ error: 'Không thể tải báo cáo đơn hàng.' });
  }
});

// ======================== BACKUP & RESTORE (SAO LƯU, KHÔI PHỤC DỮ LIỆU) ========================

async function restoreBackupPayload(payload: Record<string, unknown>, actorRole: string) {
  const knownKeys = ['systemSettings', 'roles', 'categories', 'ingredients', 'promotions', 'products'];
  const hasAnySection = knownKeys.some((k) => Array.isArray(payload[k]));
  if (!hasAnySection) {
    throw new Error('INVALID_BACKUP_FORMAT');
  }

  const restoredCounts: Record<string, number> = {};

  if (Array.isArray(payload.systemSettings)) {
    let countRestored = 0;
    for (const s of payload.systemSettings as { key: string; value: string }[]) {
      if (!s?.key) continue;
      await db
        .insert(systemSettings)
        .values({ key: String(s.key), value: String(s.value ?? ''), updatedAt: new Date() })
        .onConflictDoUpdate({
          target: systemSettings.key,
          set: { value: String(s.value ?? ''), updatedAt: new Date() },
        });
      countRestored += 1;
    }
    restoredCounts.systemSettings = countRestored;
  }

  if (Array.isArray(payload.roles)) {
    let countRestored = 0;
    for (const r of payload.roles as { code: string; name: string; description?: string; permissions?: string[] }[]) {
      if (!r?.code) continue;
      if (r.code === 'owner' && actorRole !== 'owner') continue;
      await db
        .update(roles)
        .set({
          name: String(r.name || r.code),
          description: String(r.description ?? ''),
          permissions: Array.isArray(r.permissions) ? r.permissions.map((p) => String(p)) : [],
        })
        .where(eq(roles.code, r.code));
      countRestored += 1;
    }
    restoredCounts.roles = countRestored;
  }

  const catIdRemap = new Map<number, number>();
  if (Array.isArray(payload.categories)) {
    let countRestored = 0;
    for (const c of payload.categories as {
      id?: number;
      slug: string;
      name: string;
      section?: string;
      description?: string;
      imageUrl?: string;
      isActive?: boolean;
      sortOrder?: number;
    }[]) {
      if (!c?.slug || !c?.name) continue;
      const [upserted] = await db
        .insert(categories)
        .values({
          name: c.name,
          slug: c.slug,
          section: c.section || 'main',
          description: c.description ?? '',
          imageUrl: c.imageUrl ?? '',
          isActive: c.isActive !== false,
          sortOrder: Number(c.sortOrder) || 0,
        })
        .onConflictDoUpdate({
          target: categories.slug,
          set: {
            name: c.name,
            section: c.section || 'main',
            description: c.description ?? '',
            isActive: c.isActive !== false,
            sortOrder: Number(c.sortOrder) || 0,
          },
        })
        .returning({ id: categories.id });
      if (c.id && upserted) catIdRemap.set(c.id, upserted.id);
      countRestored += 1;
    }
    restoredCounts.categories = countRestored;
  }

  const ingIdRemap = new Map<number, number>();
  if (Array.isArray(payload.ingredients)) {
    let countRestored = 0;
    for (const ing of payload.ingredients as {
      id?: number;
      code: string;
      name: string;
      unit?: string;
      stockQuantity?: number;
      minStockLevel?: number;
      importPrice?: number;
      expiryDate?: string;
    }[]) {
      if (!ing?.code || !ing?.name) continue;
      const [upserted] = await db
        .insert(ingredients)
        .values({
          code: ing.code,
          name: ing.name,
          unit: ing.unit || 'kg',
          stockQuantity: Number(ing.stockQuantity) || 0,
          minStockLevel: Number(ing.minStockLevel) || 5,
          importPrice: Number(ing.importPrice) || 0,
          expiryDate: ing.expiryDate || '',
        })
        .onConflictDoUpdate({
          target: ingredients.code,
          set: {
            name: ing.name,
            unit: ing.unit || 'kg',
            stockQuantity: Number(ing.stockQuantity) || 0,
            minStockLevel: Number(ing.minStockLevel) || 5,
            importPrice: Number(ing.importPrice) || 0,
            expiryDate: ing.expiryDate || '',
            updatedAt: new Date(),
          },
        })
        .returning({ id: ingredients.id });
      if (ing.id && upserted) ingIdRemap.set(ing.id, upserted.id);
      countRestored += 1;
    }
    restoredCounts.ingredients = countRestored;
  }

  if (Array.isArray(payload.promotions)) {
    let countRestored = 0;
    for (const p of payload.promotions as {
      code: string;
      name: string;
      description?: string;
      discountType?: string;
      discountValue?: number;
      minOrderAmount?: number;
      maxDiscountAmount?: number | null;
      maxUses?: number | null;
      startsAt?: string;
      endsAt?: string;
      isActive?: boolean;
    }[]) {
      if (!p?.code || !p?.name) continue;
      const sDt = parseValidDate(p.startsAt) ?? new Date();
      const eDt = parseValidDate(p.endsAt) ?? new Date(Date.now() + 60 * 86400000);
      await db
        .insert(promotions)
        .values({
          code: p.code,
          name: p.name,
          description: p.description ?? '',
          discountType: p.discountType === 'fixed' ? 'fixed' : 'percent',
          discountValue: Number(p.discountValue) || 10,
          minOrderAmount: Number(p.minOrderAmount) || 0,
          maxDiscountAmount: p.maxDiscountAmount ?? null,
          maxUses: p.maxUses ?? null,
          startsAt: sDt,
          endsAt: eDt,
          isActive: p.isActive !== false,
        })
        .onConflictDoUpdate({
          target: promotions.code,
          set: {
            name: p.name,
            description: p.description ?? '',
            discountType: p.discountType === 'fixed' ? 'fixed' : 'percent',
            discountValue: Number(p.discountValue) || 10,
            minOrderAmount: Number(p.minOrderAmount) || 0,
            maxDiscountAmount: p.maxDiscountAmount ?? null,
            maxUses: p.maxUses ?? null,
            startsAt: sDt,
            endsAt: eDt,
            isActive: p.isActive !== false,
          },
        });
      countRestored += 1;
    }
    restoredCounts.promotions = countRestored;
  }

  const prodIdRemap = new Map<number, number>();
  if (Array.isArray(payload.products)) {
    const allCats = await db.select().from(categories);
    const catById = new Map(allCats.map((c) => [c.id, c.id]));
    const fallbackCatId = allCats[0]?.id;
    let prodRestored = 0;

    for (const prod of payload.products as {
      id?: number;
      categoryId?: number;
      name: string;
      shortDescription?: string;
      description?: string;
      imageUrl?: string;
      basePrice?: number;
      discountPercent?: number;
      prepTimeMinutes?: number;
      isActive?: boolean;
      isFeatured?: boolean;
    }[]) {
      if (!prod?.name || !fallbackCatId) continue;
      const mappedCat = prod.categoryId ? catIdRemap.get(prod.categoryId) ?? prod.categoryId : fallbackCatId;
      const targetCatId = catById.has(mappedCat) ? mappedCat : fallbackCatId;
      const [existing] = prod.id
        ? await db.select().from(products).where(eq(products.id, prod.id)).limit(1)
        : await db.select().from(products).where(eq(products.name, prod.name)).limit(1);

      if (existing) {
        await db
          .update(products)
          .set({
            categoryId: targetCatId,
            name: prod.name,
            shortDescription: prod.shortDescription ?? '',
            description: prod.description ?? '',
            imageUrl: prod.imageUrl ?? '',
            basePrice: Number(prod.basePrice) || existing.basePrice,
            discountPercent: Number(prod.discountPercent) || 0,
            prepTimeMinutes: Number(prod.prepTimeMinutes) || 15,
            isActive: prod.isActive !== false,
            isFeatured: Boolean(prod.isFeatured),
            updatedAt: new Date(),
          })
          .where(eq(products.id, existing.id));
        if (prod.id) prodIdRemap.set(prod.id, existing.id);
        prodRestored += 1;
      } else {
        const [inserted] = await db
          .insert(products)
          .values({
            categoryId: targetCatId,
            name: prod.name,
            shortDescription: prod.shortDescription ?? '',
            description: prod.description ?? '',
            imageUrl: prod.imageUrl ?? '',
            basePrice: Math.max(1000, Number(prod.basePrice) || 35000),
            discountPercent: Math.min(90, Math.max(0, Number(prod.discountPercent) || 0)),
            prepTimeMinutes: Math.max(1, Number(prod.prepTimeMinutes) || 15),
            isActive: prod.isActive !== false,
            isFeatured: Boolean(prod.isFeatured),
          })
          .returning({ id: products.id });
        if (prod.id && inserted) prodIdRemap.set(prod.id, inserted.id);
        prodRestored += 1;
      }
    }
    restoredCounts.products = prodRestored;
  }

  // Restore product sizes if present
  if (Array.isArray(payload.productSizes) && prodIdRemap.size > 0) {
    const byProd = new Map<number, { sizeName: string; priceDelta: number; price: number; isDefault: boolean }[]>();
    for (const s of payload.productSizes as {
      productId?: number;
      sizeName?: string;
      priceDelta?: number;
      price?: number;
      isDefault?: boolean;
    }[]) {
      const targetProdId = s.productId ? prodIdRemap.get(s.productId) : undefined;
      if (!targetProdId || !s.sizeName) continue;
      const arr = byProd.get(targetProdId) ?? [];
      arr.push({
        sizeName: String(s.sizeName),
        priceDelta: Number(s.priceDelta) || 0,
        price: Number(s.price) || 0,
        isDefault: Boolean(s.isDefault),
      });
      byProd.set(targetProdId, arr);
    }
    for (const [pid, list] of byProd.entries()) {
      await db.delete(productSizes).where(eq(productSizes.productId, pid));
      await db.insert(productSizes).values(list.map((x) => ({ productId: pid, ...x })));
    }
  }

  // Restore product BOM (productIngredients) if present
  if (Array.isArray(payload.productIngredients) && prodIdRemap.size > 0) {
    const validIngs = new Set((await db.select({ id: ingredients.id }).from(ingredients)).map((i) => i.id));
    const bomByProd = new Map<number, Map<number, number>>();
    for (const b of payload.productIngredients as {
      productId?: number;
      ingredientId?: number;
      quantityRequired?: number;
    }[]) {
      const targetProdId = b.productId ? prodIdRemap.get(b.productId) : undefined;
      const targetIngId = b.ingredientId ? ingIdRemap.get(b.ingredientId) ?? b.ingredientId : undefined;
      const qty = Number(b.quantityRequired);
      if (!targetProdId || !targetIngId || !validIngs.has(targetIngId) || !Number.isFinite(qty) || qty <= 0) continue;
      const m = bomByProd.get(targetProdId) ?? new Map<number, number>();
      m.set(targetIngId, qty);
      bomByProd.set(targetProdId, m);
    }
    for (const [pid, m] of bomByProd.entries()) {
      await db.delete(productIngredients).where(eq(productIngredients.productId, pid));
      await db
        .insert(productIngredients)
        .values(Array.from(m.entries()).map(([ingredientId, quantityRequired]) => ({ productId: pid, ingredientId, quantityRequired })));
    }
  }

  return restoredCounts;
}

router.get('/backups', ADMIN_AND_OWNER, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: systemBackups.id,
        backupCode: systemBackups.backupCode,
        label: systemBackups.label,
        createdByName: systemBackups.createdByName,
        recordCounts: systemBackups.recordCounts,
        sizeBytes: systemBackups.sizeBytes,
        createdAt: systemBackups.createdAt,
      })
      .from(systemBackups)
      .orderBy(desc(systemBackups.createdAt));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Không thể tải danh sách bản sao lưu.' });
  }
});

router.post('/backups', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const { label } = req.body ?? {};
    const [rolesData, categoriesData, productsData, sizesData, ingredientsData, bomData, promotionsData, settingsData] =
      await Promise.all([
        db.select().from(roles).orderBy(asc(roles.id)),
        db.select().from(categories).orderBy(asc(categories.id)),
        db.select().from(products).orderBy(asc(products.id)),
        db.select().from(productSizes).orderBy(asc(productSizes.id)),
        db.select().from(ingredients).orderBy(asc(ingredients.id)),
        db.select().from(productIngredients).orderBy(asc(productIngredients.id)),
        db.select().from(promotions).orderBy(asc(promotions.id)),
        db.select().from(systemSettings),
      ]);

    const now = new Date();
    const backupCode = `BK-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate()
    ).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(
      now.getSeconds()
    ).padStart(2, '0')}-${crypto.randomInt(100, 999)}`;

    const payload = {
      version: '1.0',
      system: 'QuadBite',
      exportedAt: now.toISOString(),
      roles: rolesData,
      categories: categoriesData,
      products: productsData,
      productSizes: sizesData,
      ingredients: ingredientsData,
      productIngredients: bomData,
      promotions: promotionsData,
      systemSettings: settingsData,
    };

    const recordCounts: Record<string, number> = {
      roles: rolesData.length,
      categories: categoriesData.length,
      products: productsData.length,
      ingredients: ingredientsData.length,
      promotions: promotionsData.length,
      systemSettings: settingsData.length,
    };

    const sizeBytes = Buffer.byteLength(JSON.stringify(payload), 'utf8');

    const [created] = await db
      .insert(systemBackups)
      .values({
        backupCode,
        label: String(label || '').trim() || `Bản sao lưu ngày ${now.toLocaleDateString('vi-VN')}`,
        createdBy: req.authUser!.id,
        createdByName: req.authUser!.fullName,
        recordCounts,
        payload,
        sizeBytes,
      })
      .returning({
        id: systemBackups.id,
        backupCode: systemBackups.backupCode,
        label: systemBackups.label,
        createdByName: systemBackups.createdByName,
        recordCounts: systemBackups.recordCounts,
        sizeBytes: systemBackups.sizeBytes,
        createdAt: systemBackups.createdAt,
      });

    await logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.roleCode,
      action: 'SYSTEM_BACKUP_CREATE',
      entityType: 'system_backup',
      entityId: created.id,
      details: `Tạo bản sao lưu ${backupCode} (${Math.round(sizeBytes / 1024)} KB)`,
    });

    res.status(201).json(created);
  } catch (err) {
    console.error('Create backup error:', err);
    res.status(500).json({ error: 'Không thể tạo bản sao lưu dữ liệu.' });
  }
});

router.get('/backups/:id/download', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã bản sao lưu không hợp lệ.' });
    const [row] = await db.select().from(systemBackups).where(eq(systemBackups.id, id)).limit(1);
    if (!row) return res.status(404).json({ error: 'Không tìm thấy bản sao lưu.' });
    res.json({ backupCode: row.backupCode, label: row.label, createdAt: row.createdAt, payload: row.payload });
  } catch (err) {
    res.status(500).json({ error: 'Không thể tải tệp sao lưu.' });
  }
});

router.post('/backups/:id/restore', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã bản sao lưu không hợp lệ.' });
    const [row] = await db.select().from(systemBackups).where(eq(systemBackups.id, id)).limit(1);
    if (!row) return res.status(404).json({ error: 'Không tìm thấy bản sao lưu.' });

    const restoredCounts = await restoreBackupPayload(row.payload, req.authUser!.roleCode);

    await logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.roleCode,
      action: 'SYSTEM_BACKUP_RESTORE',
      entityType: 'system_backup',
      entityId: row.id,
      details: `Khôi phục dữ liệu từ bản sao lưu ${row.backupCode}`,
    });

    res.json({ success: true, backupCode: row.backupCode, restoredCounts });
  } catch (err) {
    if (err instanceof Error && err.message === 'INVALID_BACKUP_FORMAT') {
      return res.status(400).json({ error: 'Bản sao lưu không chứa cấu trúc dữ liệu QuadBite hợp lệ.' });
    }
    console.error('Restore backup error:', err);
    res.status(500).json({ error: 'Khôi phục dữ liệu thất bại.' });
  }
});

router.post('/backups/restore-json', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const raw = req.body?.payload ?? req.body;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return res.status(400).json({ error: 'Tệp sao lưu JSON không hợp lệ.' });
    }
    const restoredCounts = await restoreBackupPayload(raw as Record<string, unknown>, req.authUser!.roleCode);

    await logActivity({
      userId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.roleCode,
      action: 'SYSTEM_BACKUP_RESTORE_FILE',
      entityType: 'system_backup',
      entityId: 'upload',
      details: 'Khôi phục dữ liệu từ tệp sao lưu JSON tải lên',
    });

    res.json({ success: true, restoredCounts });
  } catch (err) {
    if (err instanceof Error && err.message === 'INVALID_BACKUP_FORMAT') {
      return res.status(400).json({ error: 'Tệp JSON không chứa dữ liệu sao lưu QuadBite hợp lệ.' });
    }
    console.error('Restore JSON error:', err);
    res.status(500).json({ error: 'Không thể khôi phục từ tệp JSON.' });
  }
});

router.delete('/backups/:id', ADMIN_AND_OWNER, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã bản sao lưu không hợp lệ.' });
    await db.delete(systemBackups).where(eq(systemBackups.id, id));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Không thể xóa bản sao lưu.' });
  }
});

export default router;
