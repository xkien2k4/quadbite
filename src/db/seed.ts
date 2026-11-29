import bcrypt from 'bcryptjs';
import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activityLogs,
  addresses,
  categories,
  ingredients,
  inventoryTransactions,
  notifications,
  orderItems,
  orders,
  payments,
  productIngredients,
  products,
  productSizes,
  promotions,
  reviews,
  roles,
  systemSettings,
  users,
} from './schema.ts';
import { ensureFullMenuSeeded } from './menuCatalog.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function ensureKitchenRoleAndAccount(): Promise<void> {
  let [kitchenRole] = await db.select().from(roles).where(eq(roles.code, 'kitchen')).limit(1);
  if (!kitchenRole) {
    [kitchenRole] = await db
      .insert(roles)
      .values({
        code: 'kitchen',
        name: 'Nhân viên bếp',
        description: 'Xem danh sách món cần làm, cập nhật trạng thái chế biến và gửi thông báo hoàn tất món',
        permissions: ['kitchen.view_queue', 'kitchen.update_status', 'kitchen.notify_done'],
      })
      .returning();
  }

  const [existingKitchenUser] = await db.select().from(users).where(eq(users.username, 'kitchen')).limit(1);
  if (!existingKitchenUser && kitchenRole) {
    const passwordHash = await bcrypt.hash('QuadBite@123', 10);
    await db.insert(users).values({
      uid: 'local-kitchen-01',
      username: 'kitchen',
      email: 'kitchen@quadbite.vn',
      passwordHash,
      fullName: 'Phạm Quốc Bảo',
      phone: '0904567890',
      roleId: kitchenRole.id,
      isActive: true,
    });
  }

  // Ensure staff role includes counter POS, kitchen ticket & return/exchange permissions
  const [staffRole] = await db.select().from(roles).where(eq(roles.code, 'staff')).limit(1);
  if (staffRole && !staffRole.permissions?.includes('order.create_pos')) {
    await db
      .update(roles)
      .set({
        name: 'Nhân viên tại quầy',
        description: 'Nhập đơn tại quầy, quản lý đơn hàng, in hóa đơn/phiếu chế biến và xử lý đổi trả món',
        permissions: [
          'order.read_all',
          'order.create_pos',
          'order.update_status',
          'order.print',
          'order.print_kitchen',
          'order.return_exchange',
          'customer.read_basic',
        ],
      })
      .where(eq(roles.id, staffRole.id));
  }
}

export async function runSeed(): Promise<void> {
  const existingRoles = await db.select({ value: count() }).from(roles);
  if ((existingRoles[0]?.value ?? 0) > 0) {
    await ensureKitchenRoleAndAccount();
    await ensureFullMenuSeeded();
    return;
  }

  console.log('[QuadBite] Seeding initial relational data into PostgreSQL...');

  // 1. Roles
  const insertedRoles = await db
    .insert(roles)
    .values([
      {
        code: 'customer',
        name: 'Khách hàng',
        description: 'Xem thực đơn, đặt hàng, thanh toán, theo dõi đơn và đánh giá món ăn',
        permissions: ['menu.read', 'order.create', 'order.read_own', 'address.manage', 'review.create'],
      },
      {
        code: 'staff',
        name: 'Nhân viên tại quầy',
        description: 'Nhập đơn tại quầy, quản lý đơn hàng, in hóa đơn/phiếu chế biến và xử lý đổi trả món',
        permissions: [
          'order.read_all',
          'order.create_pos',
          'order.update_status',
          'order.print',
          'order.print_kitchen',
          'order.return_exchange',
          'customer.read_basic',
        ],
      },
      {
        code: 'kitchen',
        name: 'Nhân viên bếp',
        description: 'Xem danh sách món cần làm, cập nhật trạng thái chế biến và gửi thông báo hoàn tất món',
        permissions: ['kitchen.view_queue', 'kitchen.update_status', 'kitchen.notify_done'],
      },
      {
        code: 'admin',
        name: 'Quản trị viên',
        description: 'Quản lý món ăn, danh mục, đơn hàng, khách hàng, nhân viên, kho, khuyến mãi, báo cáo và sao lưu',
        permissions: [
          'dashboard.read',
          'product.manage',
          'category.manage',
          'order.manage',
          'customer.manage',
          'staff.manage',
          'promotion.manage',
          'inventory.manage',
          'payment.manage',
          'report.read',
          'report.orders',
          'account.manage',
          'role.manage',
          'settings.manage',
          'backup.manage',
        ],
      },
      {
        code: 'owner',
        name: 'Chủ cửa hàng',
        description: 'Toàn quyền quản trị hệ thống, xem doanh thu, lợi nhuận và phân quyền quản trị',
        permissions: ['*'],
      },
    ])
    .returning();

  const roleMap = new Map(insertedRoles.map((r) => [r.code, r.id]));

  // 2. Demo Users (Password for all demo accounts: QuadBite@123)
  const passwordHash = await bcrypt.hash('QuadBite@123', 10);

  const insertedUsers = await db
    .insert(users)
    .values([
      {
        uid: 'local-owner-01',
        username: 'owner',
        email: 'owner@quadbite.vn',
        passwordHash,
        fullName: 'Trần Minh Quân',
        phone: '0901234567',
        roleId: roleMap.get('owner')!,
        isActive: true,
      },
      {
        uid: 'local-admin-01',
        username: 'admin',
        email: 'admin@quadbite.vn',
        passwordHash,
        fullName: 'Nguyễn Hoàng Nam',
        phone: '0902345678',
        roleId: roleMap.get('admin')!,
        isActive: true,
      },
      {
        uid: 'local-staff-01',
        username: 'staff',
        email: 'staff@quadbite.vn',
        passwordHash,
        fullName: 'Lê Thu Hà',
        phone: '0903456789',
        roleId: roleMap.get('staff')!,
        isActive: true,
      },
      {
        uid: 'local-customer-01',
        username: 'vantran',
        email: 'trhuvan@gmail.com',
        passwordHash,
        fullName: 'Van Tran',
        phone: '0912345678',
        roleId: roleMap.get('customer')!,
        isActive: true,
      },
      {
        uid: 'local-customer-02',
        username: 'nguyenvanan',
        email: 'nguyenvanan@gmail.com',
        passwordHash,
        fullName: 'Nguyễn Văn An',
        phone: '0987654321',
        roleId: roleMap.get('customer')!,
        isActive: true,
      },
      {
        uid: 'local-customer-03',
        username: 'phamthibinh',
        email: 'phamthibinh@gmail.com',
        passwordHash,
        fullName: 'Phạm Thị Bình',
        phone: '0978123456',
        roleId: roleMap.get('customer')!,
        isActive: true,
      },
    ])
    .returning();

  const userMap = new Map(insertedUsers.map((u) => [u.username, u]));
  const vanTran = userMap.get('vantran')!;
  const anUser = userMap.get('nguyenvanan')!;
  const binhUser = userMap.get('phamthibinh')!;
  const adminUser = userMap.get('admin')!;

  // 3. Addresses for Van Tran & sample customers
  await db.insert(addresses).values([
    {
      userId: vanTran.id,
      label: 'Nhà riêng',
      recipientName: 'Van Tran',
      phone: '0912345678',
      addressLine: 'Số 123 Phố Huế, Quận Hai Bà Trưng, Hà Nội',
      note: 'Gọi điện trước khi giao 5 phút',
      isDefault: true,
    },
    {
      userId: vanTran.id,
      label: 'Công ty',
      recipientName: 'Van Tran',
      phone: '0912345678',
      addressLine: 'Tầng 12 Tòa nhà Keangnam, Phạm Hùng, Nam Từ Liêm, Hà Nội',
      note: 'Gửi lễ tân tầng 1 nếu không nghe máy',
      isDefault: false,
    },
    {
      userId: vanTran.id,
      label: 'Khách sạn',
      recipientName: 'Van Tran',
      phone: '0912345678',
      addressLine: 'Số 45 Lý Thường Kiệt, Quận Hoàn Kiếm, Hà Nội',
      note: 'Giao tại sảnh chính',
      isDefault: false,
    },
    {
      userId: anUser.id,
      label: 'Nhà riêng',
      recipientName: 'Nguyễn Văn An',
      phone: '0987654321',
      addressLine: 'Số 88 Cầu Giấy, Quận Cầu Giấy, Hà Nội',
      note: '',
      isDefault: true,
    },
  ]);

  // 4. Categories (7 default categories)
  const insertedCategories = await db
    .insert(categories)
    .values([
      { name: 'Cơm', slug: 'com', section: 'main', description: 'Các món cơm rang và cơm phần nóng hổi', sortOrder: 1, isActive: true },
      { name: 'Nướng', slug: 'nuong', section: 'main', description: 'Các món nướng và chiên mắm đậm đà', sortOrder: 2, isActive: true },
      { name: 'Mì', slug: 'mi', section: 'main', description: 'Mì nước, mì trộn sợi dai thanh ngọt', sortOrder: 3, isActive: true },
      { name: 'Salad', slug: 'salad', section: 'main', description: 'Salad rau củ tươi sạch giàu dinh dưỡng', sortOrder: 4, isActive: true },
      { name: 'Súp', slug: 'sup', section: 'main', description: 'Các món súp nóng bổ dưỡng', sortOrder: 5, isActive: true },
      { name: 'Đồ uống', slug: 'do-uong', section: 'drink', description: 'Nước ép trái cây tươi và thức uống giải khát', sortOrder: 6, isActive: true },
      { name: 'Tráng miệng', slug: 'trang-mieng', section: 'dessert', description: 'Hoa quả tươi theo mùa và món tráng miệng nhẹ', sortOrder: 7, isActive: true },
    ])
    .returning();

  const catMap = new Map(insertedCategories.map((c) => [c.slug, c.id]));

  // 5. Products (8 core dishes matching demo screenshots & prompt Section 9)
  const productSeedData = [
    {
      categoryId: catMap.get('com')!,
      name: 'Cơm rang trứng',
      shortDescription: 'Cơm rang thơm ngon, đậm vị, đầy dinh dưỡng',
      description: 'Cơm rang từ gạo tám thơm tơi hạt, xào lửa lớn cùng trứng gà ta vàng ươm, cà rốt hạt lựu, đậu Hà Lan và hành lá thơm lừng. Phục vụ nóng hổi kèm nước chấm tỏi ớt.',
      imageUrl: '/src/assets/images/dish_fried_rice_1795077828143.jpg',
      basePrice: 25000,
      discountPercent: 0,
      prepTimeMinutes: 15,
      isFeatured: true,
      soldCount: 148,
      sizes: [
        { sizeName: 'Nhỏ', priceDelta: 0, price: 25000, isDefault: true },
        { sizeName: 'Vừa', priceDelta: 10000, price: 35000, isDefault: false },
        { sizeName: 'Lớn', priceDelta: 20000, price: 45000, isDefault: false },
      ],
    },
    {
      categoryId: catMap.get('nuong')!,
      name: 'Cánh gà chiên mắm',
      shortDescription: 'Cánh gà chiên mắm thơm giòn, đậm đà, vàng ruộm, kích thích vị giác ngay từ đầu.',
      description: 'Cánh gà tươi tuyển chọn chiên giòn rụm bên ngoài, mềm mọng bên trong, áo đều lớp sốt nước mắm tỏi ớt keo thơm và mè rang béo bùi.',
      imageUrl: '/src/assets/images/dish_chicken_wings_1795077827890.jpg',
      basePrice: 30000,
      discountPercent: 0,
      prepTimeMinutes: 20,
      isFeatured: true,
      soldCount: 132,
      sizes: [
        { sizeName: 'Nhỏ', priceDelta: 0, price: 30000, isDefault: true },
        { sizeName: 'Vừa', priceDelta: 15000, price: 45000, isDefault: false },
        { sizeName: 'Lớn', priceDelta: 30000, price: 60000, isDefault: false },
      ],
    },
    {
      categoryId: catMap.get('nuong')!,
      name: 'Sườn nướng',
      shortDescription: 'Sườn nướng thơm lừng, mềm ngọt, lớp ngoài cháy cạnh hấp dẫn, vị đậm đà khó cưỡng.',
      description: 'Sườn non heo tẩm ướp mật ong và gia vị đặc biệt suốt 12 giờ, nướng than hoa mềm róc xương, lớp ngoài óng ả cháy cạnh nhẹ, ăn kèm đồ chua thanh mát.',
      imageUrl: '/src/assets/images/dish_grilled_ribs_1795077828212.jpg',
      basePrice: 80000,
      discountPercent: 0,
      prepTimeMinutes: 40,
      isFeatured: true,
      soldCount: 95,
      sizes: [
        { sizeName: 'Nhỏ', priceDelta: 0, price: 80000, isDefault: true },
        { sizeName: 'Vừa', priceDelta: 30000, price: 110000, isDefault: false },
        { sizeName: 'Lớn', priceDelta: 65000, price: 145000, isDefault: false },
      ],
    },
    {
      categoryId: catMap.get('mi')!,
      name: 'Mì Vằn Thắn',
      shortDescription: 'Mì vằn thắn thơm ngon, nước dùng thanh ngọt, sợi mì dai cùng hoành thánh hấp dẫn.',
      description: 'Mì trứng tươi sợi nhỏ dai giòn, nước dùng hầm từ xương ống và tôm khô thanh ngọt, kèm xá xíu mềm thơm, sủi cảo tôm thịt đầy đặn và cải thìa xanh mướt.',
      imageUrl: '/src/assets/images/dish_wonton_noodles_1795077827921.jpg',
      basePrice: 30000,
      discountPercent: 0,
      prepTimeMinutes: 15,
      isFeatured: true,
      soldCount: 116,
      sizes: [
        { sizeName: 'Nhỏ', priceDelta: 0, price: 30000, isDefault: true },
        { sizeName: 'Vừa', priceDelta: 10000, price: 40000, isDefault: false },
        { sizeName: 'Lớn', priceDelta: 20000, price: 50000, isDefault: false },
      ],
    },
    {
      categoryId: catMap.get('salad')!,
      name: 'Salad Cá Hồi',
      shortDescription: 'Salad cá hồi tươi ngon, bơ béo mịn cùng rau xanh giòn mát.',
      description: 'Phi lê cá hồi Na Uy áp chảo vừa chín tới, kết hợp cùng xà lách thủy canh, bơ sáp, cà chua bi, dưa leo, đậu nành Nhật và sốt mè rang chua dịu.',
      imageUrl: '/src/assets/images/dish_salmon_salad_1795077827590.jpg',
      basePrice: 40000,
      discountPercent: 0,
      prepTimeMinutes: 10,
      isFeatured: false,
      soldCount: 84,
      sizes: [
        { sizeName: 'Nhỏ', priceDelta: 0, price: 40000, isDefault: true },
        { sizeName: 'Vừa', priceDelta: 15000, price: 55000, isDefault: false },
        { sizeName: 'Lớn', priceDelta: 30000, price: 70000, isDefault: false },
      ],
    },
    {
      categoryId: catMap.get('sup')!,
      name: 'Súp cua',
      shortDescription: 'Súp cua ngọt thanh vị cua, sánh mịn, bổ dưỡng, thường ăn kèm trứng gà và tiêu.',
      description: 'Súp cua biển xé thịt tự nhiên nấu sánh mịn với nước hầm xương gà, nấm đông cô, trứng cút, trứng bắc thảo và rau mùi thơm dịu.',
      imageUrl: '/src/assets/images/dish_crab_soup_1795077828246.jpg',
      basePrice: 40000,
      discountPercent: 0,
      prepTimeMinutes: 12,
      isFeatured: false,
      soldCount: 91,
      sizes: [
        { sizeName: 'Nhỏ', priceDelta: 0, price: 40000, isDefault: true },
        { sizeName: 'Vừa', priceDelta: 15000, price: 55000, isDefault: false },
        { sizeName: 'Lớn', priceDelta: 30000, price: 70000, isDefault: false },
      ],
    },
    {
      categoryId: catMap.get('do-uong')!,
      name: 'Nước cam ép',
      shortDescription: 'Nước cam ép tươi mát, giàu Vitamin C, vị chua ngọt tự nhiên, tăng cường sức khỏe.',
      description: '100% nước cam sành tươi vắt trực tiếp khi khách đặt, không chất bảo quản, phục vụ lạnh cùng lát cam tươi và lá bạc hà thanh mát.',
      imageUrl: '/src/assets/images/dish_orange_juice_1795077827794.jpg',
      basePrice: 25000,
      discountPercent: 0,
      prepTimeMinutes: 5,
      isFeatured: true,
      soldCount: 162,
      sizes: [
        { sizeName: 'Nhỏ', priceDelta: 0, price: 25000, isDefault: true },
        { sizeName: 'Vừa', priceDelta: 7000, price: 32000, isDefault: false },
        { sizeName: 'Lớn', priceDelta: 13000, price: 38000, isDefault: false },
      ],
    },
    {
      categoryId: catMap.get('trang-mieng')!,
      name: 'Hoa quả theo mùa',
      shortDescription: 'Hoa quả tươi ngọt, nhiều màu sắc, giàu vitamin, mang lại cảm giác thanh mát tự nhiên.',
      description: 'Hoa quả là món ăn tự nhiên giàu vitamin với hương vị tươi mát và màu sắc bắt mắt. Mỗi loại trái mang một mùi thơm và độ ngọt riêng, tạo nên sự hài hòa khi thưởng thức. Ăn hoa quả giúp bổ sung năng lượng, thanh lọc cơ thể và tốt cho sức khỏe.',
      imageUrl: '/src/assets/images/dish_seasonal_fruit_1795077828180.jpg',
      basePrice: 30000,
      discountPercent: 0,
      prepTimeMinutes: 20,
      isFeatured: true,
      soldCount: 109,
      sizes: [
        { sizeName: 'Nhỏ', priceDelta: 0, price: 30000, isDefault: true },
        { sizeName: 'Vừa', priceDelta: 15000, price: 45000, isDefault: false },
        { sizeName: 'Lớn', priceDelta: 30000, price: 60000, isDefault: false },
      ],
    },
  ];

  const insertedProducts: (typeof products.$inferSelect)[] = [];
  for (const item of productSeedData) {
    const [prod] = await db
      .insert(products)
      .values({
        categoryId: item.categoryId,
        name: item.name,
        shortDescription: item.shortDescription,
        description: item.description,
        imageUrl: item.imageUrl,
        basePrice: item.basePrice,
        discountPercent: item.discountPercent,
        prepTimeMinutes: item.prepTimeMinutes,
        isActive: true,
        isFeatured: item.isFeatured,
        soldCount: item.soldCount,
      })
      .returning();
    insertedProducts.push(prod);

    await db.insert(productSizes).values(
      item.sizes.map((s) => ({
        productId: prod.id,
        sizeName: s.sizeName,
        priceDelta: s.priceDelta,
        price: s.price,
        isDefault: s.isDefault,
      }))
    );
  }

  const prodByName = new Map(insertedProducts.map((p) => [p.name, p]));

  // 6. Ingredients & BOM (Product Ingredients)
  const insertedIngredients = await db
    .insert(ingredients)
    .values([
      { code: 'NL-001', name: 'Gạo tám thơm', unit: 'kg', stockQuantity: 45, minStockLevel: 10, importPrice: 22000, expiryDate: '2027-06-30' },
      { code: 'NL-002', name: 'Trứng gà tươi', unit: 'quả', stockQuantity: 120, minStockLevel: 30, importPrice: 3200, expiryDate: '2026-12-10' },
      { code: 'NL-003', name: 'Cánh gà tươi', unit: 'kg', stockQuantity: 18, minStockLevel: 8, importPrice: 85000, expiryDate: '2026-11-25' },
      { code: 'NL-004', name: 'Sườn non heo', unit: 'kg', stockQuantity: 6.5, minStockLevel: 8, importPrice: 155000, expiryDate: '2026-11-24' },
      { code: 'NL-005', name: 'Mì trứng tươi', unit: 'kg', stockQuantity: 22, minStockLevel: 6, importPrice: 42000, expiryDate: '2026-12-05' },
      { code: 'NL-006', name: 'Cá hồi Na Uy phi lê', unit: 'kg', stockQuantity: 3.2, minStockLevel: 5, importPrice: 390000, expiryDate: '2026-11-22' },
      { code: 'NL-007', name: 'Thịt cua biển', unit: 'kg', stockQuantity: 9, minStockLevel: 4, importPrice: 320000, expiryDate: '2026-11-26' },
      { code: 'NL-008', name: 'Cam sành tươi', unit: 'kg', stockQuantity: 30, minStockLevel: 10, importPrice: 28000, expiryDate: '2026-11-29' },
      { code: 'NL-009', name: 'Hoa quả tươi tổng hợp', unit: 'kg', stockQuantity: 16, minStockLevel: 6, importPrice: 55000, expiryDate: '2026-11-25' },
      { code: 'NL-010', name: 'Rau xà lách & gia vị', unit: 'kg', stockQuantity: 14, minStockLevel: 5, importPrice: 35000, expiryDate: '2026-11-24' },
    ])
    .returning();

  const ingByCode = new Map(insertedIngredients.map((i) => [i.code, i]));

  await db.insert(productIngredients).values([
    { productId: prodByName.get('Cơm rang trứng')!.id, ingredientId: ingByCode.get('NL-001')!.id, quantityRequired: 0.2 },
    { productId: prodByName.get('Cơm rang trứng')!.id, ingredientId: ingByCode.get('NL-002')!.id, quantityRequired: 2 },
    { productId: prodByName.get('Cánh gà chiên mắm')!.id, ingredientId: ingByCode.get('NL-003')!.id, quantityRequired: 0.3 },
    { productId: prodByName.get('Sườn nướng')!.id, ingredientId: ingByCode.get('NL-004')!.id, quantityRequired: 0.4 },
    { productId: prodByName.get('Mì Vằn Thắn')!.id, ingredientId: ingByCode.get('NL-005')!.id, quantityRequired: 0.18 },
    { productId: prodByName.get('Salad Cá Hồi')!.id, ingredientId: ingByCode.get('NL-006')!.id, quantityRequired: 0.15 },
    { productId: prodByName.get('Salad Cá Hồi')!.id, ingredientId: ingByCode.get('NL-010')!.id, quantityRequired: 0.12 },
    { productId: prodByName.get('Súp cua')!.id, ingredientId: ingByCode.get('NL-007')!.id, quantityRequired: 0.12 },
    { productId: prodByName.get('Nước cam ép')!.id, ingredientId: ingByCode.get('NL-008')!.id, quantityRequired: 0.35 },
    { productId: prodByName.get('Hoa quả theo mùa')!.id, ingredientId: ingByCode.get('NL-009')!.id, quantityRequired: 0.35 },
  ]);

  await db.insert(inventoryTransactions).values([
    { ingredientId: ingByCode.get('NL-001')!.id, type: 'import', quantity: 50, unitCost: 22000, note: 'Nhập kho định kỳ đầu tuần', createdBy: adminUser.id },
    { ingredientId: ingByCode.get('NL-004')!.id, type: 'import', quantity: 15, unitCost: 155000, note: 'Nhập sườn tươi lò mổ sạch', createdBy: adminUser.id },
    { ingredientId: ingByCode.get('NL-006')!.id, type: 'import', quantity: 8, unitCost: 390000, note: 'Nhập cá hồi Na Uy tươi', createdBy: adminUser.id },
  ]);

  // 7. Promotions
  const now = new Date();
  const start = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000);
  const end = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

  await db.insert(promotions).values([
    {
      code: 'QUADBITE10',
      name: 'Giảm 10% đơn từ 50.000đ',
      description: 'Áp dụng cho tất cả món ăn trên hệ thống QuadBite',
      discountType: 'percent',
      discountValue: 10,
      minOrderAmount: 50000,
      maxDiscountAmount: 50000,
      maxUses: 500,
      usedCount: 12,
      startsAt: start,
      endsAt: end,
      isActive: true,
    },
    {
      code: 'GIAM15K',
      name: 'Giảm trực tiếp 15.000đ',
      description: 'Ưu đãi khách hàng thân thiết cho đơn tối thiểu 80.000đ',
      discountType: 'fixed',
      discountValue: 15000,
      minOrderAmount: 80000,
      maxDiscountAmount: 15000,
      maxUses: 200,
      usedCount: 5,
      startsAt: start,
      endsAt: end,
      isActive: true,
    },
    {
      code: 'COMBO20',
      name: 'Giảm 20% tiệc cuối tuần',
      description: 'Áp dụng cho đơn hàng nhóm từ 150.000đ trở lên',
      discountType: 'percent',
      discountValue: 20,
      minOrderAmount: 150000,
      maxDiscountAmount: 80000,
      maxUses: 100,
      usedCount: 3,
      startsAt: start,
      endsAt: end,
      isActive: true,
    },
  ]);

  // 8. Sample Orders spanning recent days for realistic analytics & history
  const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);

  const sampleOrders = [
    {
      orderCode: 'QB-20261113-0001',
      userId: anUser.id,
      recipientName: 'Nguyễn Văn An',
      recipientPhone: '0987654321',
      deliveryAddress: 'Số 88 Cầu Giấy, Quận Cầu Giấy, Hà Nội',
      status: 'completed',
      paymentMethod: 'ewallet',
      paymentStatus: 'paid',
      createdAt: daysAgo(6),
      items: [
        { prod: prodByName.get('Sườn nướng')!, size: 'Vừa', qty: 1, price: 110000 },
        { prod: prodByName.get('Nước cam ép')!, size: 'Vừa', qty: 2, price: 32000 },
      ],
    },
    {
      orderCode: 'QB-20261115-0002',
      userId: binhUser.id,
      recipientName: 'Phạm Thị Bình',
      recipientPhone: '0978123456',
      deliveryAddress: 'Số 18 Kim Mã, Ba Đình, Hà Nội',
      status: 'completed',
      paymentMethod: 'cod',
      paymentStatus: 'paid',
      createdAt: daysAgo(4),
      items: [
        { prod: prodByName.get('Salad Cá Hồi')!, size: 'Lớn', qty: 2, price: 70000 },
        { prod: prodByName.get('Súp cua')!, size: 'Vừa', qty: 1, price: 55000 },
      ],
    },
    {
      orderCode: 'QB-20261117-0003',
      userId: vanTran.id,
      recipientName: 'Van Tran',
      recipientPhone: '0912345678',
      deliveryAddress: 'Số 123 Phố Huế, Quận Hai Bà Trưng, Hà Nội',
      status: 'completed',
      paymentMethod: 'bank',
      paymentStatus: 'paid',
      createdAt: daysAgo(2),
      items: [
        { prod: prodByName.get('Cơm rang trứng')!, size: 'Nhỏ', qty: 1, price: 25000 },
        { prod: prodByName.get('Mì Vằn Thắn')!, size: 'Nhỏ', qty: 1, price: 30000 },
        { prod: prodByName.get('Hoa quả theo mùa')!, size: 'Nhỏ', qty: 1, price: 30000 },
      ],
    },
    {
      orderCode: 'QB-20261118-0004',
      userId: anUser.id,
      recipientName: 'Nguyễn Văn An',
      recipientPhone: '0987654321',
      deliveryAddress: 'Số 88 Cầu Giấy, Quận Cầu Giấy, Hà Nội',
      status: 'delivering',
      paymentMethod: 'cod',
      paymentStatus: 'unpaid',
      createdAt: daysAgo(1),
      items: [
        { prod: prodByName.get('Cánh gà chiên mắm')!, size: 'Lớn', qty: 2, price: 60000 },
        { prod: prodByName.get('Cơm rang trứng')!, size: 'Vừa', qty: 2, price: 35000 },
      ],
    },
    {
      orderCode: 'QB-20261119-0005',
      userId: vanTran.id,
      recipientName: 'Van Tran',
      recipientPhone: '0912345678',
      deliveryAddress: 'Tầng 12 Tòa nhà Keangnam, Phạm Hùng, Nam Từ Liêm, Hà Nội',
      status: 'pending',
      paymentMethod: 'cod',
      paymentStatus: 'unpaid',
      createdAt: new Date(now.getTime() - 45 * 60 * 1000),
      items: [
        { prod: prodByName.get('Sườn nướng')!, size: 'Nhỏ', qty: 1, price: 80000 },
        { prod: prodByName.get('Nước cam ép')!, size: 'Nhỏ', qty: 2, price: 25000 },
      ],
    },
  ];

  for (const ord of sampleOrders) {
    const subtotal = ord.items.reduce((acc, i) => acc + i.price * i.qty, 0);
    const [createdOrder] = await db
      .insert(orders)
      .values({
        orderCode: ord.orderCode,
        userId: ord.userId,
        recipientName: ord.recipientName,
        recipientPhone: ord.recipientPhone,
        deliveryAddress: ord.deliveryAddress,
        addressLabel: 'Nhà riêng',
        customerNote: 'Ít cay, giao nóng giúp mình',
        status: ord.status,
        subtotal,
        shippingFee: 0,
        discountAmount: 0,
        totalAmount: subtotal,
        paymentMethod: ord.paymentMethod,
        paymentStatus: ord.paymentStatus,
        inventoryDeducted: ord.status !== 'pending',
        statusHistory: [
          { status: 'pending', timestamp: ord.createdAt.toISOString(), actor: ord.recipientName, note: 'Đặt hàng thành công' },
          ...(ord.status !== 'pending'
            ? [{ status: ord.status, timestamp: new Date(ord.createdAt.getTime() + 15 * 60000).toISOString(), actor: 'Lê Thu Hà (Nhân viên)', note: 'Cập nhật trạng thái xử lý' }]
            : []),
        ],
        createdAt: ord.createdAt,
        updatedAt: ord.createdAt,
      })
      .returning();

    await db.insert(orderItems).values(
      ord.items.map((item) => ({
        orderId: createdOrder.id,
        productId: item.prod.id,
        productName: item.prod.name,
        productImage: item.prod.imageUrl,
        sizeName: item.size,
        quantity: item.qty,
        unitPrice: item.price,
        totalPrice: item.price * item.qty,
      }))
    );

    await db.insert(payments).values({
      orderId: createdOrder.id,
      method: ord.paymentMethod,
      amount: subtotal,
      status: ord.paymentStatus,
      transactionCode: `TXN-${ord.orderCode}`,
      isSimulated: ord.paymentMethod !== 'cod',
      paidAt: ord.paymentStatus === 'paid' ? ord.createdAt : null,
      note: ord.paymentMethod === 'cod' ? 'Thu tiền mặt khi giao hàng' : 'Thanh toán trực tuyến (Chế độ mô phỏng)',
      createdAt: ord.createdAt,
    });
  }

  // 9. Sample Reviews
  await db.insert(reviews).values([
    {
      productId: prodByName.get('Cơm rang trứng')!.id,
      userId: vanTran.id,
      rating: 5,
      comment: 'Cơm rang tơi hạt, nóng hổi, giao hàng rất nhanh!',
    },
    {
      productId: prodByName.get('Sườn nướng')!.id,
      userId: anUser.id,
      rating: 5,
      comment: 'Sườn nướng mềm thấm vị, đáng tiền.',
    },
    {
      productId: prodByName.get('Hoa quả theo mùa')!.id,
      userId: binhUser.id,
      rating: 5,
      comment: 'Trái cây rất tươi và ngọt, đóng gói sạch sẽ.',
    },
  ]);

  // 10. Sample Notifications
  await db.insert(notifications).values([
    {
      userId: vanTran.id,
      title: 'Đơn hàng QB-20261117-0003 đã hoàn thành',
      message: 'Cảm ơn bạn đã đặt món tại QuadBite. Hãy để lại đánh giá để nhận ưu đãi nhé!',
      type: 'order',
      linkUrl: '/orders',
      isRead: false,
    },
    {
      userId: vanTran.id,
      title: 'Ưu đãi mã QUADBITE10',
      message: 'Nhập mã QUADBITE10 để được giảm ngay 10% cho đơn từ 50.000đ.',
      type: 'promotion',
      linkUrl: '/',
      isRead: false,
    },
  ]);

  // 11. System Settings
  await db.insert(systemSettings).values([
    { key: 'store_name', value: 'QuadBite Fast Food' },
    { key: 'store_phone', value: '1900 6868' },
    { key: 'store_email', value: 'lienhe@quadbite.vn' },
    { key: 'store_address', value: '171 Phan Đăng Lưu, Kiến An, Hải Phòng' },
    { key: 'open_hours', value: '08:00 - 22:30 hằng ngày' },
    { key: 'shipping_fee', value: '0' },
    { key: 'free_shipping_threshold', value: '100000' },
    { key: 'bank_name', value: 'VietinBank' },
    { key: 'bank_account', value: '0936634399' },
    { key: 'ewallet_enabled', value: 'true' },
    { key: 'bank_enabled', value: 'true' },
    { key: 'payment_simulation_mode', value: 'true' },
    { key: 'demo_mode', value: 'true' },
  ]);

  // 12. Activity Log
  await db.insert(activityLogs).values({
    userId: adminUser.id,
    actorName: adminUser.fullName,
    actorRole: 'admin',
    action: 'SYSTEM_INIT',
    entityType: 'system',
    entityId: '0',
    details: 'Khởi tạo dữ liệu mẫu hệ thống QuadBite thành công',
  });

  await ensureFullMenuSeeded();

  console.log('[QuadBite] Seed completed successfully.');
}

export async function getUserWithRoleById(userId: number) {
  const rows = await db
    .select({
      id: users.id,
      uid: users.uid,
      username: users.username,
      email: users.email,
      fullName: users.fullName,
      phone: users.phone,
      avatarUrl: users.avatarUrl,
      isActive: users.isActive,
      roleId: users.roleId,
      roleCode: roles.code,
      roleName: roles.name,
      permissions: roles.permissions,
      createdAt: users.createdAt,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(eq(users.id, userId))
    .limit(1);

  return rows[0] ?? null;
}
