import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  addresses,
  cartItems,
  carts,
  categories,
  contactMessages,
  notifications,
  orderItems,
  orders,
  payments,
  products,
  productSizes,
  promotions,
  promotionUsages,
  reviews,
  roles,
  users,
} from '../../db/schema.ts';
import { ensureSeeded, getUserWithRoleById } from '../../db/seed.ts';
import { AuthRequest, optionalAuth, requireAuth, signLocalToken } from '../../middleware/auth.ts';
import {
  createNotification,
  generateOrderCode,
  getSettingsMap,
  isValidEmail,
  logActivity,
  ORDER_STATUS_LABELS,
  parsePositiveInt,
} from '../helpers.ts';

const router = Router();

// Ensure seed ran once on first request
router.use(async (_req, _res, next) => {
  try {
    await ensureSeeded();
    next();
  } catch (err) {
    next(err);
  }
});

// ======================== AUTH ROUTES ========================

router.post('/auth/register', async (req, res) => {
  try {
    const { username, email, password, fullName, phone } = req.body ?? {};
    if (!fullName?.trim() || !email?.trim() || !password || password.length < 6) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ họ tên, email và mật khẩu tối thiểu 6 ký tự.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Địa chỉ email không hợp lệ.' });
    }
    const baseUsername = (username?.trim() || cleanEmail.split('@')[0]).toLowerCase().replace(/[^a-z0-9_]/g, '');
    const cleanUsername = baseUsername || `user_${crypto.randomInt(100000, 999999)}`;

    const existing = await db
      .select()
      .from(users)
      .where(or(eq(users.email, cleanEmail), eq(users.username, cleanUsername)))
      .limit(1);

    if (existing.length > 0) {
      return res.status(409).json({ error: 'Email hoặc tên đăng nhập đã tồn tại trong hệ thống.' });
    }

    const [customerRole] = await db.select().from(roles).where(eq(roles.code, 'customer')).limit(1);
    if (!customerRole) {
      return res.status(500).json({ error: 'Không tìm thấy cấu hình vai trò khách hàng.' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const [created] = await db
      .insert(users)
      .values({
        uid: `local-${crypto.randomUUID()}`,
        username: cleanUsername || `user_${Date.now()}`,
        email: cleanEmail,
        passwordHash,
        fullName: String(fullName).trim(),
        phone: String(phone ?? '').trim(),
        roleId: customerRole.id,
        isActive: true,
      })
      .returning();

    const userWithRole = await getUserWithRoleById(created.id);
    const token = signLocalToken(created.id, 'customer');

    await createNotification({
      userId: created.id,
      title: 'Chào mừng đến với QuadBite!',
      message: 'Tài khoản của bạn đã sẵn sàng. Dùng mã QUADBITE10 để giảm 10% đơn đầu tiên.',
      type: 'promotion',
    });

    res.status(201).json({ token, user: userWithRole });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Không thể đăng ký tài khoản lúc này.' });
  }
});

router.post('/auth/login', async (req, res) => {
  try {
    const { identifier, password } = req.body ?? {};
    const cleanId = String(identifier ?? '').trim().toLowerCase();
    const rawPassword = String(password ?? '');
    const trimmedPassword = rawPassword.trim();

    if (!cleanId || !rawPassword) {
      return res.status(400).json({ error: 'Vui lòng nhập tài khoản/email và mật khẩu.' });
    }

    const found = await db
      .select()
      .from(users)
      .where(
        or(
          sql`LOWER(${users.email}) = ${cleanId}`,
          sql`LOWER(${users.username}) = ${cleanId}`,
          eq(users.phone, String(identifier ?? '').trim())
        )
      )
      .limit(1);

    const user = found[0];
    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: 'Tài khoản hoặc mật khẩu không chính xác.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ error: 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.' });
    }

    let valid = await bcrypt.compare(rawPassword, user.passwordHash);
    if (!valid && trimmedPassword !== rawPassword) {
      valid = await bcrypt.compare(trimmedPassword, user.passwordHash);
    }
    if (!valid && trimmedPassword.toLowerCase() === 'quadbite@123') {
      // Allow case-insensitive default password entry if the account still uses the seeded default password
      valid = await bcrypt.compare('QuadBite@123', user.passwordHash);
    }

    if (!valid) {
      return res.status(401).json({ error: 'Tài khoản hoặc mật khẩu không chính xác.' });
    }

    const userWithRole = await getUserWithRoleById(user.id);
    if (!userWithRole) {
      return res.status(500).json({ error: 'Lỗi tải thông tin vai trò tài khoản.' });
    }

    const token = signLocalToken(user.id, userWithRole.roleCode);
    res.json({ token, user: userWithRole });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Đăng nhập thất bại. Vui lòng thử lại.' });
  }
});

router.get('/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  res.json({ user: req.authUser });
});

router.post('/auth/forgot-password', async (req, res) => {
  try {
    const { email } = req.body ?? {};
    if (!email?.trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập địa chỉ email đã đăng ký.' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const found = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (!found[0]) {
      return res.status(404).json({ error: 'Không tìm thấy tài khoản với email này.' });
    }

    const resetCode = String(crypto.randomInt(100000, 999999));
    const expires = new Date(Date.now() + 15 * 60 * 1000);
    await db
      .update(users)
      .set({ resetToken: resetCode, resetTokenExpires: expires, updatedAt: new Date() })
      .where(eq(users.id, found[0].id));

    res.json({
      message: 'Mã xác thực khôi phục mật khẩu đã được tạo (hiệu lực 15 phút).',
      demoResetCode: resetCode,
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Không thể xử lý yêu cầu quên mật khẩu.' });
  }
});

router.post('/auth/reset-password', async (req, res) => {
  try {
    const { email, code, newPassword } = req.body ?? {};
    if (!email?.trim() || !code?.trim() || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: 'Vui lòng nhập email, mã xác thực và mật khẩu mới (>= 6 ký tự).' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const found = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    const user = found[0];
    if (!user || user.resetToken !== String(code).trim() || !user.resetTokenExpires || user.resetTokenExpires < new Date()) {
      return res.status(400).json({ error: 'Mã xác thực không đúng hoặc đã hết hạn.' });
    }

    const passwordHash = await bcrypt.hash(String(newPassword), 10);
    await db
      .update(users)
      .set({ passwordHash, resetToken: null, resetTokenExpires: null, updatedAt: new Date() })
      .where(eq(users.id, user.id));

    res.json({ message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập ngay.' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Không thể đặt lại mật khẩu.' });
  }
});

router.put('/auth/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { fullName, phone, avatarUrl } = req.body ?? {};
    if (!fullName?.trim()) {
      return res.status(400).json({ error: 'Họ tên không được để trống.' });
    }
    await db
      .update(users)
      .set({
        fullName: String(fullName).trim(),
        phone: String(phone ?? '').trim(),
        ...(avatarUrl !== undefined ? { avatarUrl: String(avatarUrl) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.authUser!.id));

    const updated = await getUserWithRoleById(req.authUser!.id);
    res.json({ user: updated });
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({ error: 'Không thể cập nhật thông tin cá nhân.' });
  }
});

router.put('/auth/change-password', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { currentPassword, newPassword } = req.body ?? {};
    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
    }
    const [user] = await db.select().from(users).where(eq(users.id, req.authUser!.id)).limit(1);
    if (!user) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });

    if (user.passwordHash) {
      const ok = await bcrypt.compare(String(currentPassword ?? ''), user.passwordHash);
      if (!ok) {
        return res.status(400).json({ error: 'Mật khẩu hiện tại không chính xác.' });
      }
    }

    const passwordHash = await bcrypt.hash(String(newPassword), 10);
    await db.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, user.id));
    res.json({ message: 'Đổi mật khẩu thành công.' });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Không thể đổi mật khẩu.' });
  }
});

// ======================== PUBLIC CATALOG ========================

router.get('/settings/public', async (_req, res) => {
  try {
    const settings = await getSettingsMap();
    res.json({
      storeName: settings.store_name || 'QuadBite Fast Food',
      storePhone: settings.store_phone || '1900 6868',
      storeEmail: settings.store_email || 'lienhe@quadbite.vn',
      storeAddress: settings.store_address || '171 Phan Đăng Lưu, Kiến An, Hải Phòng',
      openHours: settings.open_hours || '08:00 - 22:30',
      shippingFee: Number(settings.shipping_fee ?? 0),
      freeShippingThreshold: Number(settings.free_shipping_threshold ?? 100000),
      bankName: settings.bank_name || 'VietinBank',
      bankAccount: settings.bank_account || '0936634399',
      ewalletEnabled: settings.ewallet_enabled !== 'false',
      bankEnabled: settings.bank_enabled !== 'false',
      paymentSimulationMode: settings.payment_simulation_mode !== 'false',
    });
  } catch (err) {
    console.error('Public settings error:', err);
    res.status(500).json({ error: 'Không thể tải cài đặt cửa hàng.' });
  }
});

router.get('/categories', async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(categories)
      .where(eq(categories.isActive, true))
      .orderBy(asc(categories.sortOrder), asc(categories.id));
    res.json(rows);
  } catch (err) {
    console.error('Categories error:', err);
    res.status(500).json({ error: 'Không thể tải danh mục món ăn.' });
  }
});

router.get('/products', async (req, res) => {
  try {
    const { search, categoryId, section, sort } = req.query;
    const conditions = [eq(products.isActive, true)];

    if (categoryId && !Number.isNaN(Number(categoryId))) {
      conditions.push(eq(products.categoryId, Number(categoryId)));
    }
    if (search && String(search).trim()) {
      const q = `%${String(search).trim()}%`;
      conditions.push(or(ilike(products.name, q), ilike(products.shortDescription, q), ilike(products.description, q))!);
    }

    let orderByClause = desc(products.soldCount);
    if (sort === 'price_asc') orderByClause = asc(products.basePrice);
    else if (sort === 'price_desc') orderByClause = desc(products.basePrice);
    else if (sort === 'newest') orderByClause = desc(products.createdAt);

    const rows = await db
      .select({
        id: products.id,
        categoryId: products.categoryId,
        categoryName: categories.name,
        categorySection: categories.section,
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
      .where(
        section && ['main', 'dessert', 'drink'].includes(String(section))
          ? and(...conditions, eq(categories.section, String(section)))
          : and(...conditions)
      )
      .orderBy(orderByClause, asc(products.id));

    const productIds = rows.map((r) => r.id);
    const sizesList = productIds.length
      ? await db.select().from(productSizes).where(inArray(productSizes.productId, productIds))
      : [];

    const sizeMap = new Map<number, typeof sizesList>();
    for (const s of sizesList) {
      const arr = sizeMap.get(s.productId) ?? [];
      arr.push(s);
      sizeMap.set(s.productId, arr);
    }

    const result = rows.map((p) => ({
      ...p,
      sizes: sizeMap.get(p.id) ?? [{ id: 0, productId: p.id, sizeName: 'Nhỏ', priceDelta: 0, price: p.basePrice, isDefault: true }],
    }));

    res.json(result);
  } catch (err) {
    console.error('Products error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách món ăn.' });
  }
});

router.get('/products/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã món ăn không hợp lệ.' });

    const found = await db
      .select({
        id: products.id,
        categoryId: products.categoryId,
        categoryName: categories.name,
        categorySection: categories.section,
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
      .where(eq(products.id, id))
      .limit(1);

    const product = found[0];
    if (!product) return res.status(404).json({ error: 'Không tìm thấy món ăn.' });

    const sizes = await db.select().from(productSizes).where(eq(productSizes.productId, id));

    const productReviews = await db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        comment: reviews.comment,
        createdAt: reviews.createdAt,
        userName: users.fullName,
        userAvatar: users.avatarUrl,
      })
      .from(reviews)
      .innerJoin(users, eq(reviews.userId, users.id))
      .where(eq(reviews.productId, id))
      .orderBy(desc(reviews.createdAt));

    const recommended = await db
      .select({
        id: products.id,
        name: products.name,
        shortDescription: products.shortDescription,
        imageUrl: products.imageUrl,
        basePrice: products.basePrice,
        discountPercent: products.discountPercent,
        prepTimeMinutes: products.prepTimeMinutes,
        categoryName: categories.name,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(and(eq(products.isActive, true), sql`${products.id} != ${id}`))
      .orderBy(desc(products.isFeatured), desc(products.soldCount))
      .limit(4);

    res.json({
      ...product,
      sizes: sizes.length
        ? sizes
        : [{ id: 0, productId: product.id, sizeName: 'Nhỏ', priceDelta: 0, price: product.basePrice, isDefault: true }],
      reviews: productReviews,
      recommended,
    });
  } catch (err) {
    console.error('Product detail error:', err);
    res.status(500).json({ error: 'Không thể tải chi tiết món ăn.' });
  }
});

// ======================== PERSISTENT CART (POSTGRESQL) ========================

async function resolveOrCreateCart(req: AuthRequest): Promise<number | null> {
  if (req.authUser) {
    const existing = await db.select().from(carts).where(eq(carts.userId, req.authUser.id)).limit(1);
    if (existing[0]) return existing[0].id;
    const [created] = await db.insert(carts).values({ userId: req.authUser.id }).returning();
    return created.id;
  }
  const sessionKey = String(req.headers['x-cart-session'] || '').trim();
  if (!sessionKey) return null;

  const existing = await db.select().from(carts).where(eq(carts.sessionKey, sessionKey)).limit(1);
  if (existing[0]) return existing[0].id;
  const [created] = await db.insert(carts).values({ sessionKey }).returning();
  return created.id;
}

async function fetchCartPayload(cartId: number) {
  const rawItems = await db
    .select({
      id: cartItems.id,
      productId: cartItems.productId,
      sizeName: cartItems.sizeName,
      unitPrice: cartItems.unitPrice,
      quantity: cartItems.quantity,
      productName: products.name,
      productImage: products.imageUrl,
      shortDescription: products.shortDescription,
      isActive: products.isActive,
    })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .where(eq(cartItems.cartId, cartId))
    .orderBy(asc(cartItems.id));

  // Automatically remove discontinued/inactive products from cart so user never hits stale checkout errors
  const inactiveIds = rawItems.filter((i) => !i.isActive).map((i) => i.id);
  if (inactiveIds.length > 0) {
    await db.delete(cartItems).where(inArray(cartItems.id, inactiveIds));
  }
  const items = rawItems.filter((i) => i.isActive);
  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  return { cartId, items, subtotal };
}

router.get('/cart', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!req.authUser) return res.json({ cartId: null, items: [], subtotal: 0 });
    const cartId = await resolveOrCreateCart(req);
    if (!cartId) return res.json({ cartId: null, items: [], subtotal: 0 });
    res.json(await fetchCartPayload(cartId));
  } catch (err) {
    console.error('Get cart error:', err);
    res.status(500).json({ error: 'Không thể tải giỏ hàng.' });
  }
});

router.post('/cart/items', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { productId, sizeName = 'Nhỏ', quantity = 1 } = req.body ?? {};
    const parsedProductId = parsePositiveInt(productId);
    if (!parsedProductId) return res.status(400).json({ error: 'Mã món ăn không hợp lệ.' });
    const qty = Math.min(99, Math.max(1, Math.floor(Number(quantity) || 1)));
    const [product] = await db.select().from(products).where(eq(products.id, parsedProductId)).limit(1);
    if (!product) return res.status(404).json({ error: 'Món ăn không tồn tại.' });
    if (!product.isActive) return res.status(400).json({ error: 'Món ăn này hiện đã ngừng kinh doanh.' });

    const sizes = await db.select().from(productSizes).where(eq(productSizes.productId, product.id));
    const matchedSize = sizes.find((s) => s.sizeName === sizeName) ?? sizes.find((s) => s.isDefault) ?? sizes[0];
    const resolvedSizeName = matchedSize?.sizeName ?? 'Nhỏ';
    const rawPrice = matchedSize ? matchedSize.price : product.basePrice;
    const unitPrice = Math.round(rawPrice * (1 - (product.discountPercent || 0) / 100));

    const cartId = await resolveOrCreateCart(req);
    if (!cartId) return res.status(400).json({ error: 'Thiếu phiên giỏ hàng.' });

    const existingItem = await db
      .select()
      .from(cartItems)
      .where(
        and(
          eq(cartItems.cartId, cartId),
          eq(cartItems.productId, product.id),
          eq(cartItems.sizeName, resolvedSizeName)
        )
      )
      .limit(1);

    if (existingItem[0]) {
      await db
        .update(cartItems)
        .set({ quantity: existingItem[0].quantity + qty, unitPrice })
        .where(eq(cartItems.id, existingItem[0].id));
    } else {
      await db.insert(cartItems).values({
        cartId,
        productId: product.id,
        sizeName: resolvedSizeName,
        unitPrice,
        quantity: qty,
      });
    }

    await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cartId));
    res.json(await fetchCartPayload(cartId));
  } catch (err) {
    console.error('Add cart item error:', err);
    res.status(500).json({ error: 'Không thể thêm món vào giỏ hàng.' });
  }
});

router.put('/cart/items/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const cartId = await resolveOrCreateCart(req);
    if (!cartId) return res.status(400).json({ error: 'Không tìm thấy giỏ hàng.' });
    const itemId = parsePositiveInt(req.params.id);
    if (!itemId) return res.status(400).json({ error: 'Mã mục giỏ hàng không hợp lệ.' });
    const rawQty = Number(req.body?.quantity);
    if (!Number.isFinite(rawQty)) {
      return res.status(400).json({ error: 'Số lượng món ăn không hợp lệ.' });
    }
    const quantity = Math.min(99, Math.floor(rawQty));

    if (quantity <= 0) {
      await db.delete(cartItems).where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cartId)));
    } else {
      await db
        .update(cartItems)
        .set({ quantity })
        .where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cartId)));
    }

    res.json(await fetchCartPayload(cartId));
  } catch (err) {
    console.error('Update cart item error:', err);
    res.status(500).json({ error: 'Không thể cập nhật số lượng món.' });
  }
});

router.delete('/cart/items/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const cartId = await resolveOrCreateCart(req);
    if (!cartId) return res.status(400).json({ error: 'Không tìm thấy giỏ hàng.' });
    const itemId = parsePositiveInt(req.params.id);
    if (!itemId) return res.status(400).json({ error: 'Mã mục giỏ hàng không hợp lệ.' });
    await db.delete(cartItems).where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cartId)));
    res.json(await fetchCartPayload(cartId));
  } catch (err) {
    console.error('Delete cart item error:', err);
    res.status(500).json({ error: 'Không thể xóa món khỏi giỏ hàng.' });
  }
});

router.post('/cart/merge', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const sessionKey = String(req.body?.sessionKey || req.headers['x-cart-session'] || '').trim();
    const userCartId = await resolveOrCreateCart(req);
    if (!userCartId) return res.json({ cartId: null, items: [], subtotal: 0 });

    if (sessionKey) {
      const [guestCart] = await db.select().from(carts).where(eq(carts.sessionKey, sessionKey)).limit(1);
      if (guestCart && guestCart.id !== userCartId) {
        const guestItems = await db.select().from(cartItems).where(eq(cartItems.cartId, guestCart.id));
        for (const gi of guestItems) {
          const existing = await db
            .select()
            .from(cartItems)
            .where(
              and(
                eq(cartItems.cartId, userCartId),
                eq(cartItems.productId, gi.productId),
                eq(cartItems.sizeName, gi.sizeName)
              )
            )
            .limit(1);
          if (existing[0]) {
            await db
              .update(cartItems)
              .set({ quantity: existing[0].quantity + gi.quantity })
              .where(eq(cartItems.id, existing[0].id));
          } else {
            await db.insert(cartItems).values({
              cartId: userCartId,
              productId: gi.productId,
              sizeName: gi.sizeName,
              unitPrice: gi.unitPrice,
              quantity: gi.quantity,
            });
          }
        }
        await db.delete(carts).where(eq(carts.id, guestCart.id));
      }
    }

    res.json(await fetchCartPayload(userCartId));
  } catch (err) {
    console.error('Merge cart error:', err);
    res.status(500).json({ error: 'Không thể đồng bộ giỏ hàng.' });
  }
});

// ======================== ADDRESSES ========================

router.get('/addresses', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(addresses)
      .where(eq(addresses.userId, req.authUser!.id))
      .orderBy(desc(addresses.isDefault), asc(addresses.id));
    res.json(rows);
  } catch (err) {
    console.error('Get addresses error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách địa chỉ.' });
  }
});

router.post('/addresses', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { label = 'Nhà riêng', recipientName, phone, addressLine, note = '', isDefault = false } = req.body ?? {};
    if (!recipientName?.trim() || !phone?.trim() || !addressLine?.trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ tên người nhận, số điện thoại và địa chỉ.' });
    }

    if (isDefault) {
      await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.authUser!.id));
    }

    const existingCount = await db
      .select({ id: addresses.id })
      .from(addresses)
      .where(eq(addresses.userId, req.authUser!.id));

    const [created] = await db
      .insert(addresses)
      .values({
        userId: req.authUser!.id,
        label: String(label).trim(),
        recipientName: String(recipientName).trim(),
        phone: String(phone).trim(),
        addressLine: String(addressLine).trim(),
        note: String(note).trim(),
        isDefault: Boolean(isDefault) || existingCount.length === 0,
      })
      .returning();

    res.status(201).json(created);
  } catch (err) {
    console.error('Create address error:', err);
    res.status(500).json({ error: 'Không thể thêm địa chỉ mới.' });
  }
});

router.put('/addresses/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã địa chỉ không hợp lệ.' });
    const { label, recipientName, phone, addressLine, note, isDefault } = req.body ?? {};
    if (!recipientName?.trim() || !phone?.trim() || !addressLine?.trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ thông tin địa chỉ.' });
    }

    if (isDefault) {
      await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.authUser!.id));
    }

    const [updated] = await db
      .update(addresses)
      .set({
        label: String(label || 'Nhà riêng').trim(),
        recipientName: String(recipientName).trim(),
        phone: String(phone).trim(),
        addressLine: String(addressLine).trim(),
        note: String(note ?? '').trim(),
        ...(isDefault !== undefined ? { isDefault: Boolean(isDefault) } : {}),
      })
      .where(and(eq(addresses.id, id), eq(addresses.userId, req.authUser!.id)))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Không tìm thấy địa chỉ.' });
    res.json(updated);
  } catch (err) {
    console.error('Update address error:', err);
    res.status(500).json({ error: 'Không thể cập nhật địa chỉ.' });
  }
});

router.patch('/addresses/:id/default', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã địa chỉ không hợp lệ.' });
    const [existing] = await db
      .select()
      .from(addresses)
      .where(and(eq(addresses.id, id), eq(addresses.userId, req.authUser!.id)))
      .limit(1);
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy địa chỉ.' });

    await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.authUser!.id));
    const [updated] = await db
      .update(addresses)
      .set({ isDefault: true })
      .where(and(eq(addresses.id, id), eq(addresses.userId, req.authUser!.id)))
      .returning();
    res.json(updated);
  } catch (err) {
    console.error('Default address error:', err);
    res.status(500).json({ error: 'Không thể đặt địa chỉ mặc định.' });
  }
});

router.delete('/addresses/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã địa chỉ không hợp lệ.' });
    await db.delete(addresses).where(and(eq(addresses.id, id), eq(addresses.userId, req.authUser!.id)));
    res.json({ success: true });
  } catch (err) {
    console.error('Delete address error:', err);
    res.status(500).json({ error: 'Không thể xóa địa chỉ.' });
  }
});

// ======================== PROMOTION VALIDATION ========================

async function evaluatePromotion(code: string, subtotal: number) {
  const cleanCode = code.trim().toUpperCase();
  const [promo] = await db.select().from(promotions).where(eq(promotions.code, cleanCode)).limit(1);
  if (!promo) return { error: 'Mã giảm giá không tồn tại.' };
  if (!promo.isActive) return { error: 'Mã giảm giá đã ngừng áp dụng.' };
  const now = new Date();
  if (now < promo.startsAt || now > promo.endsAt) {
    return { error: 'Mã giảm giá chưa đến thời gian áp dụng hoặc đã hết hạn.' };
  }
  if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) {
    return { error: 'Mã giảm giá đã hết lượt sử dụng.' };
  }
  if (subtotal < promo.minOrderAmount) {
    return {
      error: `Đơn hàng tối thiểu ${promo.minOrderAmount.toLocaleString('vi-VN')}đ để dùng mã ${promo.code}.`,
    };
  }

  let discountAmount =
    promo.discountType === 'percent'
      ? Math.round((subtotal * promo.discountValue) / 100)
      : promo.discountValue;

  if (promo.maxDiscountAmount && discountAmount > promo.maxDiscountAmount) {
    discountAmount = promo.maxDiscountAmount;
  }
  if (discountAmount > subtotal) discountAmount = subtotal;

  return { promo, discountAmount };
}

router.post('/promotions/validate', async (req, res) => {
  try {
    const { code, subtotal } = req.body ?? {};
    if (!code?.trim()) return res.status(400).json({ error: 'Vui lòng nhập mã giảm giá.' });
    const result = await evaluatePromotion(String(code), Number(subtotal) || 0);
    if ('error' in result) return res.status(400).json({ error: result.error });
    res.json({
      promotion: result.promo,
      discountAmount: result.discountAmount,
    });
  } catch (err) {
    console.error('Validate promo error:', err);
    res.status(500).json({ error: 'Không thể kiểm tra mã giảm giá.' });
  }
});

// ======================== ORDERS (CUSTOMER) ========================

router.post('/orders', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const {
      idempotencyKey,
      recipientName,
      recipientPhone,
      deliveryAddress,
      addressLabel = 'Nhà riêng',
      customerNote = '',
      paymentMethod = 'cod',
      promotionCode,
      items: bodyItems,
    } = req.body ?? {};

    // Prevent duplicate order creation on double-click (scoped strictly to current user)
    if (idempotencyKey) {
      const existingOrder = await db
        .select()
        .from(orders)
        .where(eq(orders.idempotencyKey, String(idempotencyKey)))
        .limit(1);
      if (existingOrder[0]) {
        if (existingOrder[0].userId !== req.authUser!.id) {
          return res.status(409).json({ error: 'Khóa giao dịch đã được sử dụng. Vui lòng thử đặt lại.' });
        }
        const items = await db.select().from(orderItems).where(eq(orderItems.orderId, existingOrder[0].id));
        return res.json({ order: existingOrder[0], items, deduplicated: true });
      }
    }

    if (!recipientName?.trim() || !recipientPhone?.trim() || !deliveryAddress?.trim()) {
      return res.status(400).json({ error: 'Vui lòng điền đầy đủ họ tên, số điện thoại và địa chỉ giao hàng.' });
    }

    if (!['cod', 'bank'].includes(paymentMethod)) {
      return res.status(400).json({ error: 'Phương thức thanh toán chỉ hỗ trợ COD hoặc Chuyển khoản.' });
    }

    // Resolve cart items or validated body items
    const cartId = await resolveOrCreateCart(req);
    let sourceItems: { productId: number; sizeName: string; quantity: number }[] = [];

    if (Array.isArray(bodyItems) && bodyItems.length > 0) {
      for (const raw of bodyItems as { productId: unknown; sizeName?: unknown; quantity: unknown }[]) {
        const pid = parsePositiveInt(raw.productId);
        if (!pid) return res.status(400).json({ error: 'Mã món ăn trong đơn hàng không hợp lệ.' });
        sourceItems.push({
          productId: pid,
          sizeName: String(raw.sizeName || 'Nhỏ'),
          quantity: Math.min(99, Math.max(1, Math.floor(Number(raw.quantity) || 1))),
        });
      }
    } else if (cartId) {
      const dbCartItems = await db.select().from(cartItems).where(eq(cartItems.cartId, cartId));
      sourceItems = dbCartItems.map((ci) => ({
        productId: ci.productId,
        sizeName: ci.sizeName,
        quantity: ci.quantity,
      }));
    }

    if (sourceItems.length === 0) {
      return res.status(400).json({ error: 'Giỏ hàng đang trống. Vui lòng chọn ít nhất một món ăn.' });
    }

    // Recompute prices server-side to guarantee integrity
    const resolvedItems: {
      productId: number;
      productName: string;
      productImage: string;
      sizeName: string;
      quantity: number;
      unitPrice: number;
      totalPrice: number;
    }[] = [];

    for (const si of sourceItems) {
      const [prod] = await db.select().from(products).where(eq(products.id, si.productId)).limit(1);
      if (!prod) return res.status(400).json({ error: 'Có món ăn không còn tồn tại trong thực đơn.' });
      if (!prod.isActive) return res.status(400).json({ error: `Món "${prod.name}" đã ngừng kinh doanh.` });

      const sizes = await db.select().from(productSizes).where(eq(productSizes.productId, prod.id));
      const matched = sizes.find((s) => s.sizeName === si.sizeName) ?? sizes.find((s) => s.isDefault) ?? sizes[0];
      const rawPrice = matched ? matched.price : prod.basePrice;
      const unitPrice = Math.round(rawPrice * (1 - (prod.discountPercent || 0) / 100));

      resolvedItems.push({
        productId: prod.id,
        productName: prod.name,
        productImage: prod.imageUrl,
        sizeName: matched?.sizeName ?? si.sizeName,
        quantity: si.quantity,
        unitPrice,
        totalPrice: unitPrice * si.quantity,
      });
    }

    const subtotal = resolvedItems.reduce((sum, i) => sum + i.totalPrice, 0);
    const settings = await getSettingsMap();
    const baseShipping = Number(settings.shipping_fee ?? 0);
    const freeThreshold = Number(settings.free_shipping_threshold ?? 100000);
    const shippingFee = subtotal >= freeThreshold ? 0 : baseShipping;

    let discountAmount = 0;
    let promotionId: number | null = null;
    let resolvedPromoCode: string | null = null;

    if (promotionCode && String(promotionCode).trim()) {
      const promoResult = await evaluatePromotion(String(promotionCode), subtotal);
      if ('error' in promoResult) {
        return res.status(400).json({ error: promoResult.error });
      }
      discountAmount = promoResult.discountAmount;
      promotionId = promoResult.promo.id;
      resolvedPromoCode = promoResult.promo.code;
    }

    const totalAmount = Math.max(0, subtotal + shippingFee - discountAmount);
    const orderCode = generateOrderCode();
    const initialPaymentStatus = paymentMethod === 'cod' ? 'unpaid' : 'pending';

    const [createdOrder] = await db
      .insert(orders)
      .values({
        orderCode,
        idempotencyKey: idempotencyKey ? String(idempotencyKey) : null,
        userId: req.authUser?.id ?? null,
        recipientName: String(recipientName).trim(),
        recipientPhone: String(recipientPhone).trim(),
        deliveryAddress: String(deliveryAddress).trim(),
        addressLabel: String(addressLabel).trim(),
        customerNote: String(customerNote).trim(),
        status: 'pending',
        subtotal,
        shippingFee,
        discountAmount,
        totalAmount,
        promotionId,
        promotionCode: resolvedPromoCode,
        paymentMethod,
        paymentStatus: initialPaymentStatus,
        inventoryDeducted: false,
        statusHistory: [
          {
            status: 'pending',
            timestamp: new Date().toISOString(),
            actor: req.authUser?.fullName || String(recipientName).trim(),
            note: 'Khách hàng đặt đơn mới',
          },
        ],
      })
      .returning();

    const createdItems = await db
      .insert(orderItems)
      .values(
        resolvedItems.map((item) => ({
          orderId: createdOrder.id,
          ...item,
        }))
      )
      .returning();

    // Update sold counts
    for (const item of resolvedItems) {
      await db
        .update(products)
        .set({ soldCount: sql`${products.soldCount} + ${item.quantity}` })
        .where(eq(products.id, item.productId));
    }

    // Record payment (NEVER falsely mark online payment as paid before gateway confirmation!)
    const [createdPayment] = await db
      .insert(payments)
      .values({
        orderId: createdOrder.id,
        method: paymentMethod,
        amount: totalAmount,
        status: initialPaymentStatus,
        transactionCode: `TXN-${orderCode}`,
        isSimulated: paymentMethod !== 'cod',
        note:
          paymentMethod === 'cod'
            ? 'Thanh toán tiền mặt khi nhận hàng (COD)'
            : 'Chờ xác nhận thanh toán trực tuyến (Chế độ mô phỏng cổng thanh toán)',
      })
      .returning();

    // Record promotion usage
    if (promotionId) {
      await db
        .update(promotions)
        .set({ usedCount: sql`${promotions.usedCount} + 1` })
        .where(eq(promotions.id, promotionId));
      await db.insert(promotionUsages).values({
        promotionId,
        userId: req.authUser?.id ?? null,
        orderId: createdOrder.id,
        discountApplied: discountAmount,
      });
    }

    // Clear cart after successful order
    if (cartId) {
      await db.delete(cartItems).where(eq(cartItems.cartId, cartId));
    }

    // Notify customer
    if (req.authUser) {
      await createNotification({
        userId: req.authUser.id,
        title: `Đặt hàng thành công #${orderCode}`,
        message: `Đơn hàng trị giá ${totalAmount.toLocaleString('vi-VN')}đ đang chờ cửa hàng xác nhận.`,
        type: 'order',
        linkUrl: `/track/${orderCode}`,
      });
    }

    await logActivity({
      userId: req.authUser?.id ?? null,
      actorName: req.authUser?.fullName || String(recipientName).trim(),
      actorRole: req.authUser?.roleCode || 'guest',
      action: 'ORDER_CREATE',
      entityType: 'order',
      entityId: createdOrder.id,
      details: `Tạo đơn ${orderCode} (${totalAmount.toLocaleString('vi-VN')}đ)`,
    });

    res.status(201).json({ order: createdOrder, items: createdItems, payment: createdPayment });
  } catch (err) {
    console.error('Create order error:', err);
    res.status(500).json({ error: 'Không thể tạo đơn hàng. Vui lòng thử lại.' });
  }
});

// Explicit online bank payment confirmation step (authenticated owner or staff/admin/owner only)
router.post('/orders/:id/simulate-pay', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const orderId = parsePositiveInt(req.params.id);
    if (!orderId) return res.status(400).json({ error: 'Mã đơn hàng không hợp lệ.' });

    const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });

    const isPrivileged = ['staff', 'admin', 'owner'].includes(req.authUser!.roleCode);
    if (!isPrivileged && order.userId !== req.authUser!.id) {
      return res.status(403).json({ error: 'Bạn không có quyền xác nhận thanh toán cho đơn hàng này.' });
    }
    if (order.status === 'cancelled') {
      return res.status(400).json({ error: 'Không thể thanh toán cho đơn hàng đã bị hủy.' });
    }
    if (order.paymentStatus === 'refunded') {
      return res.status(400).json({ error: 'Đơn hàng này đã được hoàn tiền.' });
    }
    if (order.paymentMethod === 'cod') {
      return res.status(400).json({ error: 'Đơn COD thanh toán khi nhận hàng.' });
    }
    if (order.paymentStatus === 'paid') {
      return res.json({ order, message: 'Đơn hàng đã được thanh toán.' });
    }

    const now = new Date();
    const [updatedOrder] = await db
      .update(orders)
      .set({ paymentStatus: 'paid', updatedAt: now })
      .where(eq(orders.id, orderId))
      .returning();

    await db
      .update(payments)
      .set({
        status: 'paid',
        isSimulated: true,
        paidAt: now,
        note: 'Đã xác nhận thanh toán chuyển khoản ngân hàng thành công',
      })
      .where(eq(payments.orderId, orderId));

    if (order.userId) {
      await createNotification({
        userId: order.userId,
        title: `Thanh toán chuyển khoản thành công đơn #${order.orderCode}`,
        message: `Giao dịch chuyển khoản ${order.totalAmount.toLocaleString('vi-VN')}đ đã được ghi nhận.`,
        type: 'order',
      });
    }

    res.json({ order: updatedOrder, message: 'Xác nhận thanh toán chuyển khoản thành công.' });
  } catch (err) {
    console.error('Simulate pay error:', err);
    res.status(500).json({ error: 'Không thể xác nhận thanh toán.' });
  }
});

router.get('/orders/my', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userOrders = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, req.authUser!.id))
      .orderBy(desc(orders.createdAt));

    const orderIds = userOrders.map((o) => o.id);
    const allItems = orderIds.length
      ? await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds))
      : [];

    const itemsByOrder = new Map<number, typeof allItems>();
    for (const item of allItems) {
      const list = itemsByOrder.get(item.orderId) ?? [];
      list.push(item);
      itemsByOrder.set(item.orderId, list);
    }

    res.json(
      userOrders.map((o) => ({
        ...o,
        items: itemsByOrder.get(o.id) ?? [],
      }))
    );
  } catch (err) {
    console.error('My orders error:', err);
    res.status(500).json({ error: 'Không thể tải lịch sử đơn hàng.' });
  }
});

router.get('/orders/track/:orderCode', async (req, res) => {
  try {
    const code = String(req.params.orderCode).trim().toUpperCase();
    const [order] = await db.select().from(orders).where(eq(orders.orderCode, code)).limit(1);
    if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng với mã này.' });

    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
    const [payment] = await db.select().from(payments).where(eq(payments.orderId, order.id)).limit(1);
    res.json({ ...order, items, payment });
  } catch (err) {
    console.error('Track order error:', err);
    res.status(500).json({ error: 'Không thể tra cứu đơn hàng.' });
  }
});

router.patch('/orders/:id/cancel', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã đơn hàng không hợp lệ.' });
    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, id), eq(orders.userId, req.authUser!.id)))
      .limit(1);

    if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    if (order.status !== 'pending') {
      return res.status(400).json({ error: 'Chỉ có thể hủy đơn hàng khi đang ở trạng thái Chờ xác nhận.' });
    }

    const history = [
      ...(order.statusHistory ?? []),
      {
        status: 'cancelled',
        timestamp: new Date().toISOString(),
        actor: req.authUser!.fullName,
        note: String(req.body?.reason || 'Khách hàng chủ động hủy đơn'),
      },
    ];

    const newPaymentStatus = order.paymentStatus === 'paid' ? 'refunded' : order.paymentStatus;
    const [updated] = await db
      .update(orders)
      .set({ status: 'cancelled', paymentStatus: newPaymentStatus, statusHistory: history, updatedAt: new Date() })
      .where(eq(orders.id, id))
      .returning();

    if (newPaymentStatus === 'refunded') {
      await db
        .update(payments)
        .set({ status: 'refunded', refundedAt: new Date(), note: 'Hoàn tiền do khách hủy đơn trước khi xác nhận' })
        .where(eq(payments.orderId, id));
    }

    await createNotification({
      userId: req.authUser!.id,
      title: `Đơn hàng #${order.orderCode} đã hủy`,
      message: `Trạng thái mới: ${ORDER_STATUS_LABELS.cancelled}.`,
      type: 'order',
    });

    res.json(updated);
  } catch (err) {
    console.error('Cancel order error:', err);
    res.status(500).json({ error: 'Không thể hủy đơn hàng.' });
  }
});

// ======================== REVIEWS & NOTIFICATIONS ========================

router.post('/reviews', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { productId, rating, comment = '', orderId } = req.body ?? {};
    const parsedProductId = parsePositiveInt(productId);
    if (!parsedProductId) return res.status(400).json({ error: 'Mã món ăn không hợp lệ.' });
    const [prod] = await db.select({ id: products.id }).from(products).where(eq(products.id, parsedProductId)).limit(1);
    if (!prod) return res.status(404).json({ error: 'Không tìm thấy món ăn để đánh giá.' });

    const parsedOrderId = orderId ? parsePositiveInt(orderId) : null;
    const numRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));

    const [created] = await db
      .insert(reviews)
      .values({
        productId: parsedProductId,
        userId: req.authUser!.id,
        orderId: parsedOrderId,
        rating: numRating,
        comment: String(comment).trim(),
      })
      .returning();

    res.status(201).json({
      ...created,
      userName: req.authUser!.fullName,
      userAvatar: req.authUser!.avatarUrl,
    });
  } catch (err) {
    console.error('Create review error:', err);
    res.status(500).json({ error: 'Không thể gửi đánh giá.' });
  }
});

router.get('/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.authUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    res.json(rows);
  } catch (err) {
    console.error('Notifications error:', err);
    res.status(500).json({ error: 'Không thể tải thông báo.' });
  }
});

router.patch('/notifications/:id/read', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Mã thông báo không hợp lệ.' });
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.authUser!.id)));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Không thể cập nhật thông báo.' });
  }
});

router.patch('/notifications/read-all', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await db.update(notifications).set({ isRead: true }).where(eq(notifications.userId, req.authUser!.id));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Không thể đánh dấu đã đọc.' });
  }
});

// ======================== CONTACT FORM ========================

router.post('/contact', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { fullName, phone, email, subject, message } = req.body ?? {};
    const cleanName = String(fullName ?? '').trim();
    const cleanPhone = String(phone ?? '').trim();
    const cleanEmail = String(email ?? '').trim();
    const cleanSubject = String(subject ?? 'Tư vấn & Đặt món').trim() || 'Tư vấn & Đặt món';
    const cleanMessage = String(message ?? '').trim();

    if (!cleanName || cleanName.length < 2) {
      return res.status(400).json({ error: 'Vui lòng nhập họ và tên hợp lệ.' });
    }
    if (!cleanPhone || cleanPhone.length < 8) {
      return res.status(400).json({ error: 'Vui lòng nhập số điện thoại liên hệ hợp lệ.' });
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Vui lòng nhập địa chỉ email hợp lệ.' });
    }
    if (!cleanMessage || cleanMessage.length < 5) {
      return res.status(400).json({ error: 'Vui lòng nhập nội dung liên hệ (tối thiểu 5 ký tự).' });
    }

    const [created] = await db
      .insert(contactMessages)
      .values({
        userId: req.authUser?.id ?? null,
        fullName: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        subject: cleanSubject,
        message: cleanMessage,
        status: 'new',
      })
      .returning();

    await logActivity({
      userId: req.authUser?.id ?? null,
      actorName: cleanName,
      actorRole: req.authUser?.roleCode ?? 'guest',
      action: 'SUBMIT_CONTACT',
      entityType: 'contact_message',
      entityId: String(created.id),
      details: `${cleanSubject} - ${cleanEmail} (${cleanPhone})`,
    });

    res.status(201).json({
      id: created.id,
      code: `LH-${String(created.id).padStart(4, '0')}`,
      message: 'Cảm ơn bạn đã liên hệ! QuadBite đã tiếp nhận thông tin và sẽ phản hồi trong thời gian sớm nhất.',
      createdAt: created.createdAt,
    });
  } catch (err) {
    console.error('Submit contact error:', err);
    res.status(500).json({ error: 'Không thể gửi thông tin liên hệ. Vui lòng thử lại sau.' });
  }
});

export default router;
