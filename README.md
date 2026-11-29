# QuadBite — Hệ Thống Quản Lý Và Bán Hàng Cửa Hàng Đồ Ăn Nhanh

Hệ thống web hoàn chỉnh (Full-stack React + TypeScript + Express + PostgreSQL/Cloud SQL + Drizzle ORM + Firebase Authentication) xây dựng cho cửa hàng đồ ăn nhanh **QuadBite** tại **171 Phan Đăng Lưu, Kiến An, Hải Phòng**.

---

## 1. Chi Tiết Toàn Bộ Tài Khoản Hệ Thống (Admin, Nhân Viên Quầy, Nhân Viên Bếp, Chủ Cửa Hàng & Khách Hàng)

> **Lưu ý bảo mật giao diện**: Hệ thống đã ẩn phần đăng nhập nhanh trên trang `/login` và tách bạch hoàn toàn nút điều hướng theo đúng vai trò: tài khoản **Quản trị / Chủ cửa hàng** chỉ hiển thị nút **`Quản trị`** (`/admin`), tài khoản **Nhân viên tại quầy** chỉ hiển thị nút **`Nhân viên`** (`/staff`), tài khoản **Nhân viên bếp** chỉ hiển thị nút **`Bếp`** (`/kitchen`), còn **Khách hàng** không hiển thị các nút vận hành này.

### 1.1. Bảng Thông Tin Đăng Nhập Đầy Đủ

Mật khẩu mặc định của tất cả các tài khoản khởi tạo sẵn: **`QuadBite@123`**

| Vai trò | Mã vai trò (`roleCode`) | Email đăng nhập | Tên đăng nhập (`username`) | Mật khẩu | Họ và tên | Số điện thoại | Cổng truy cập |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Chủ cửa hàng (Owner)** | `owner` | `owner@quadbite.vn` | `owner` | `QuadBite@123` | Trần Minh Quân | `0901000001` | Chỉ `/admin` (nút `Quản trị`) |
| **Quản trị viên (Admin)** | `admin` | `admin@quadbite.vn` | `admin` | `QuadBite@123` | Nguyễn Hoàng Nam | `0901000002` | Chỉ `/admin` (nút `Quản trị`) |
| **Nhân viên tại quầy (Staff)** | `staff` | `staff@quadbite.vn` | `staff` | `QuadBite@123` | Lê Thu Hà | `0901000003` | Chỉ `/staff` (nút `Nhân viên`) |
| **Nhân viên bếp (Kitchen)** | `kitchen` | `kitchen@quadbite.vn` | `kitchen` | `QuadBite@123` | Phạm Quốc Bảo | `0904567890` | Chỉ `/kitchen` (nút `Bếp`) |
| **Khách hàng (Customer)** | `customer` | `trhuvan@gmail.com` | `vantran` | `QuadBite@123` | Van Tran | `0987654321` | `/`, `/menu`, `/profile`, `/orders` |

> Bạn có thể đăng nhập bằng **Email**, **Tên đăng nhập (`username`)** hoặc **Số điện thoại** tại trang `/login`. Khách hàng mới có thể tự đăng ký tài khoản trực tiếp tại mục **Đăng ký**.

---

### 1.2. Phân Quyền Chi Tiết Theo Từng Vai Trò (RBAC)

#### 1) Chủ cửa hàng — `owner@quadbite.vn` (`owner`)
- **Nút hiển thị trên Header sau khi đăng nhập**: Chỉ hiển thị nút `Quản trị` (không hiển thị nút `Nhân viên`).
- **Đường dẫn truy cập**: Cổng `/admin` và các trang cửa hàng (không truy cập cổng `/staff`).
- **Quyền hạn**:
  - Toàn bộ quyền của **Quản trị viên (`admin`)**.
  - Xem số liệu **lợi nhuận ước tính** trong báo cáo thống kê.
  - Có quyền **gán hoặc thu hồi vai trò Chủ cửa hàng (`owner`)** và quản lý toàn bộ tài khoản quản trị cấp cao.

#### 2) Quản trị viên — `admin@quadbite.vn` (`admin`)
- **Nút hiển thị trên Header sau khi đăng nhập**: Chỉ hiển thị nút `Quản trị` (không hiển thị nút `Nhân viên`).
- **Đường dẫn truy cập**: Cổng `/admin` (đã tích hợp sẵn đầy đủ Quản lý đơn hàng và Quản lý khách hàng; bị chặn nếu cố truy cập cổng `/staff`).
- **Quyền hạn trong cổng Quản trị (`/admin`)**:
  - **Tổng quan & Thống kê doanh thu**: Xem doanh thu theo ngày/tháng/năm, trạng thái đơn hàng, top món bán chạy, doanh thu theo danh mục, xuất báo cáo `.csv` (Excel) và in PDF.
  - **Xem báo cáo đơn hàng**: Lọc báo cáo chi tiết theo khoảng thời gian, kênh đặt hàng (`Online` / `Tại quầy POS`), trạng thái, phương thức thanh toán, thống kê đổi/trả & hoàn tiền, xuất `.csv` và in PDF.
  - **Quản lý món ăn & Quản lý menu (Danh mục)**: Thêm, sửa, xóa món ăn và danh mục; tải ảnh món; cấu hình kích cỡ (`Nhỏ`, `Vừa`, `Lớn`); gắn định mức nguyên liệu (BOM); bật/tắt trạng thái kinh doanh.
  - **Quản lý đơn hàng & Đổi trả món**: Duyệt và cập nhật trạng thái đơn, in hóa đơn & **Phiếu chế biến bếp**, xử lý yêu cầu đổi/trả món và hoàn tiền, tự động trừ kho nguyên liệu 1 lần duy nhất.
  - **Quản lý khách hàng**: Xem danh sách, lịch sử mua hàng, tổng chi tiêu và khóa/mở khóa tài khoản khách hàng.
  - **Quản lý nhân viên**: Tạo tài khoản nhân viên tại quầy (`staff`) hoặc nhân viên bếp (`kitchen`), cập nhật thông tin, đổi trạng thái hoạt động.
  - **Quản lý khuyến mãi**: Tạo/sửa/xóa mã giảm giá, giới hạn lượt dùng, giá trị đơn tối thiểu và thời gian hiệu lực.
  - **Quản lý tồn kho nguyên liệu**: Nhập kho, xuất kho, điều chỉnh tồn, theo dõi cảnh báo nguyên liệu dưới mức tối thiểu và lịch sử biến động kho.
  - **Quản lý thanh toán**: Theo dõi giao dịch COD / chuyển khoản, xác nhận đã thanh toán và xử lý hoàn tiền.
  - **Quản lý tài khoản & Phân quyền người dùng**: Cấp/đổi vai trò người dùng (`customer`, `staff`, `kitchen`, `admin`, `owner`), khóa/mở tài khoản và cấu hình **Ma trận phân quyền** chi tiết theo từng vai trò.
  - **Sao lưu, khôi phục dữ liệu**: Tạo bản sao lưu (snapshot) toàn bộ dữ liệu cửa hàng trong PostgreSQL, tải xuống tệp `.json`, khôi phục từ bản sao lưu đã lưu hoặc tải lên tệp `.json` để khôi phục.
  - **Cấu hình hệ thống & Nhật ký hoạt động**: Cập nhật tên cửa hàng, địa chỉ, hotline, email, giờ mở cửa, phí giao hàng, thông tin tài khoản ngân hàng nhận chuyển khoản và xem lịch sử thao tác (`activity_logs`).

#### 3) Nhân viên tại quầy — `staff@quadbite.vn` (`staff`)
- **Nút hiển thị trên Header sau khi đăng nhập**: Chỉ hiển thị nút `Nhân viên` (không hiển thị nút `Quản trị` và `Bếp`).
- **Đường dẫn truy cập**: Chỉ `/staff` (nếu cố tình truy cập `/admin` hoặc `/kitchen` sẽ hiển thị màn hình từ chối quyền và API quản trị trả về `403 Forbidden`).
- **Quyền hạn trong cổng Nhân viên tại quầy (`/staff`)**:
  - **Nhập đơn tại quầy (POS)**: Tạo đơn cho khách ăn tại quán (nhập số bàn) hoặc mang về, chọn món & kích cỡ, áp mã khuyến mãi, thu tiền mặt (COD) hoặc chuyển khoản, tự động trừ kho và chuyển thẳng phiếu sang bếp.
  - **Quản lý đơn hàng & In hóa đơn / Phiếu chế biến**: Xem danh sách đơn Online & Tại quầy, xác nhận đơn, cập nhật trạng thái, xác nhận thanh toán, in **Hóa đơn bán hàng** và in **Phiếu chế biến bếp**.
  - **Xử lý đổi trả món**: Lập phiếu đổi món hoặc hoàn tiền cho đơn hàng, ghi rõ lý do & số tiền hoàn, duyệt/hoàn tất phiếu đổi trả và gửi thông báo cho khách.
  - **Tra cứu khách hàng (Chỉ xem)**: Xem thông tin liên hệ và lịch sử đơn hàng của khách.

#### 4) Nhân viên bếp — `kitchen@quadbite.vn` (`kitchen`)
- **Nút hiển thị trên Header sau khi đăng nhập**: Chỉ hiển thị nút `Bếp` (không hiển thị nút `Nhân viên` và `Quản trị`).
- **Đường dẫn truy cập**: Chỉ `/kitchen` (bị chặn truy cập `/admin` và `/staff`).
- **Quyền hạn trong cổng Bếp (`/kitchen`)**:
  - **Xem danh sách món cần làm (KDS)**: Xem tổng hợp số lượng từng món + kích cỡ đang chờ/đang chế biến và danh sách từng phiếu đơn (Online & Tại quầy) kèm ghi chú khách hàng.
  - **Cập nhật trạng thái đơn**: Nhận đơn bắt đầu chế biến (`confirmed -> preparing`) và chuyển trạng thái hoàn tất chế biến (`preparing -> delivering`).
  - **Gửi thông báo hoàn tất món**: Gửi thông báo tức thì kèm ghi chú bếp đến **Nhân viên tại quầy** và **Khách hàng**, đồng thời in **Phiếu chế biến bếp**.

#### 5) Khách hàng — `trhuvan@gmail.com` (`customer`)
- **Nút hiển thị trên Header sau khi đăng nhập**: Không hiển thị `Nhân viên`, `Bếp` và `Quản trị`, chỉ hiển thị menu tài khoản cá nhân và nút `Giỏ hàng`.
- **Quyền hạn**: Xem trang chủ giới thiệu, xem menu & chi tiết món ăn, thêm vào giỏ hàng, đặt món, quản lý nhiều địa chỉ giao hàng, áp dụng mã giảm giá, chọn thanh toán **COD** hoặc **Chuyển khoản**, xem trạng thái đơn hàng, xem lịch sử đơn, đánh giá món ăn và gửi liên hệ.

---

### 1.3. Hướng Dẫn Đăng Nhập & Tạo Thêm Tài Khoản Nhân Viên / Bếp / Quản Trị

1. **Đăng nhập vào cổng Quản trị, Nhân viên tại quầy hoặc Nhân viên bếp**:
   - Nhấn nút **`Đăng nhập`** trên góc phải Header (hoặc truy cập trực tiếp `/login`, `/admin`, `/staff`, `/kitchen`).
   - Nhập email tài khoản quản trị (`admin@quadbite.vn` / `owner@quadbite.vn`), nhân viên quầy (`staff@quadbite.vn`) hoặc nhân viên bếp (`kitchen@quadbite.vn`) cùng mật khẩu **`QuadBite@123`**.
   - Sau khi đăng nhập thành công, Header chỉ hiển thị duy nhất nút tương ứng với vai trò của bạn (**`Quản trị`**, **`Nhân viên`** hoặc **`Bếp`**).
2. **Tạo thêm tài khoản Nhân viên, Bếp hoặc Quản trị viên mới**:
   - Đăng nhập bằng `admin@quadbite.vn` hoặc `owner@quadbite.vn` -> vào **`Quản trị` (`/admin`)**.
   - Chọn mục **`Nhân viên`** để thêm nhân viên tại quầy / nhân viên bếp mới, hoặc chọn mục **`Tài khoản & Phân quyền`** để cấp vai trò (`staff`, `kitchen`, `admin`, `owner`) và chỉnh sửa ma trận quyền hạn.

---

## 2. Thông Tin Cửa Hàng, Thực Đơn & Phương Thức Thanh Toán

- **Tên cửa hàng**: QuadBite Fast Food
- **Địa chỉ**: `171 Phan Đăng Lưu, Kiến An, Hải Phòng`
- **Hotline**: `1900 6868`
- **Email**: `lienhe@quadbite.vn`
- **Giờ mở cửa**: `08:00 - 22:30 hằng ngày`
- **Thực đơn có sẵn**: **70 món ăn** trải đều **10 món / mỗi danh mục** (`Cơm`, `Nướng`, `Mì`, `Salad`, `Súp`, `Đồ uống`, `Tráng miệng`), đầy đủ 3 kích cỡ `Nhỏ`, `Vừa`, `Lớn`.
- **Quy định mua hàng**: Khách hàng **bắt buộc phải đăng nhập hoặc đăng ký tài khoản** mới được thêm món vào giỏ hàng và đặt mua.
- **Phương thức thanh toán hỗ trợ**:
  1. **Thanh toán khi nhận hàng (COD)** (`cod`)
  2. **Thanh toán chuyển khoản ngân hàng** (`bank`):
     - **Ngân hàng**: `VietinBank`
     - **Số tài khoản**: `0936634399`
     - Hỗ trợ mã QR VietQR tự động theo tổng tiền & mã đơn hàng (có thể chỉnh sửa tại `/admin` -> **Cài đặt hệ thống**).

---

## 3. Mã Khuyến Mãi Mẫu

- **`QUADBITE10`**: Giảm 10% (tối đa 50.000đ) cho đơn từ 50.000đ
- **`GIAM15K`**: Giảm trực tiếp 15.000đ cho đơn từ 80.000đ
- **`COMBO20`**: Giảm 20% (tối đa 80.000đ) cho đơn từ 150.000đ

---

## 4. Kiến Trúc Cơ Sở Dữ Liệu Quan Hệ (PostgreSQL — 23 Bảng)

Toàn bộ lược đồ được định nghĩa trong `src/db/schema.ts` với đầy đủ khóa chính, khóa ngoại và ràng buộc toàn vẹn:

1. `roles` — Vai trò & ma trận phân quyền người dùng
2. `users` — Tài khoản người dùng (hỗ trợ cả Local JWT & Firebase UID)
3. `categories` — Danh mục món ăn (Cơm, Nướng, Mì, Salad, Súp, Đồ uống, Tráng miệng)
4. `products` — Món ăn (giá, giảm giá, thời gian chuẩn bị, nổi bật, trạng thái kinh doanh)
5. `product_sizes` — Bảng giá theo kích cỡ (`Nhỏ`, `Vừa`, `Lớn`)
6. `carts` — Giỏ hàng lưu trữ lâu dài (theo tài khoản hoặc phiên khách)
7. `cart_items` — Chi tiết món trong giỏ hàng
8. `addresses` — Sổ nhiều địa chỉ nhận hàng (`Nhà riêng`, `Công ty`, `Khách sạn`)
9. `promotions` — Chương trình khuyến mãi & mã giảm giá
10. `orders` — Đơn hàng Online & Tại quầy POS (`order_channel`, `kitchen_notified_at`, `kitchen_note`, `idempotency_key`, `inventory_deducted`, `status_history`)
11. `order_items` — Chi tiết món ăn trong đơn hàng
12. `payments` — Lịch sử thanh toán COD / chuyển khoản, mã giao dịch & hoàn tiền
13. `promotion_usages` — Lịch sử áp dụng mã giảm giá
14. `ingredients` — Kho nguyên liệu & mức tồn kho tối thiểu
15. `inventory_transactions` — Lịch sử nhập kho, xuất kho và trừ kho tự động theo đơn
16. `product_ingredients` — Định mức nguyên liệu (BOM) cho từng món ăn
17. `reviews` — Đánh giá & xếp hạng sao món ăn
18. `notifications` — Thông báo cập nhật trạng thái đơn hàng, thông báo hoàn tất món từ bếp & khuyến mãi
19. `activity_logs` — Nhật ký hoạt động quản trị
20. `system_settings` — Cấu hình cửa hàng, phí giao hàng và thông tin chuyển khoản
21. `contact_messages` — Lưu trữ tin nhắn liên hệ từ khách hàng qua trang `/contact`
22. `order_returns` — Phiếu xử lý đổi món / hoàn tiền cho đơn hàng
23. `system_backups` — Các bản sao lưu dữ liệu (snapshot JSON) phục vụ sao lưu & khôi phục hệ thống

---

## 5. Các Trang & Luồng Chức Năng Chính

- **Trang chủ (`/`)**: Giới thiệu cửa hàng QuadBite, hình ảnh món ăn nổi bật đặt nhanh và cam kết dịch vụ.
- **Thực đơn đặt món (`/menu`)**: Bố cục 2 cột (Menu bên trái, Đơn hàng của bạn bên phải), tìm kiếm, lọc theo danh mục, sắp xếp giá tăng/giảm/phổ biến.
- **Chi tiết món ăn (`/product/:id`)**: Chọn kích cỡ (`Lớn`, `Vừa`, `Nhỏ`), tăng giảm số lượng, thêm vào giỏ hàng tức thì, món ăn gợi ý và đánh giá.
- **Xác nhận đặt hàng (`/checkout`)**: Quản lý địa chỉ giao hàng, áp dụng mã giảm giá, chọn **Thanh toán khi nhận hàng (COD)** hoặc **Thanh toán chuyển khoản**, gửi ghi chú cho nhà hàng.
- **Liên hệ (`/contact`)**: Biểu mẫu gửi liên hệ (Họ tên, SĐT, Email, Chủ đề, Nội dung) lưu trực tiếp vào cơ sở dữ liệu, hiển thị thông tin cửa hàng tại `171 Phan Đăng Lưu, Kiến An, Hải Phòng` và nhúng bản đồ Google Maps.
- **Theo dõi & Tài khoản (`/track`, `/orders`, `/profile`, `/notifications`)**: Tra cứu trạng thái đơn hàng, xem lịch sử đơn, cập nhật hồ sơ và sổ địa chỉ.
- **Cổng Nhân viên tại quầy (`/staff`)**: Nhập đơn tại quầy (POS), quản lý đơn hàng, in hóa đơn / phiếu chế biến, xử lý đổi trả món và tra cứu khách hàng.
- **Cổng Nhân viên bếp (`/kitchen`)**: Màn hình bếp (KDS) xem danh sách món cần làm, cập nhật trạng thái chế biến, gửi thông báo hoàn tất món và in phiếu chế biến.
- **Cổng Quản trị (`/admin`)**: Đầy đủ các phân hệ quản lý cửa hàng (Menu, Món, Khuyến mãi, Nhân viên, Tồn kho, Doanh thu, Báo cáo đơn hàng) và quản trị hệ thống (Tài khoản, Ma trận phân quyền, Cấu hình hệ thống, Sao lưu & Khôi phục dữ liệu).

---

## 6. Hướng Dẫn Cài Đặt & Chạy Dự Án

```bash
# 1. Cài đặt thư viện
npm install

# 2. Chạy môi trường phát triển (Express API + Vite trên cổng 3000)
npm run dev

# 3. Kiểm tra kiểu TypeScript & biên dịch production
npm run lint
npm run build
npm start
```
