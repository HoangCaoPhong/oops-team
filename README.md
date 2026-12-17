# OOPS! · Hack@Hustly 2026

Nhánh `feat/hustly-react` được tạo từ `dev` tại `a58dae8`. Đây là bản dựng lại giao diện công khai của [Hustly](https://www.hustlyspace.com/) và [trang Dự án](https://www.hustlyspace.com/projects) bằng React, TypeScript và Vite. Dùng nhánh này làm giao diện nền. Nhánh `feat/search-profile` có nhiều tệp cùng đường dẫn và được phát triển độc lập.

## Phạm vi

- Trang chủ có ô tìm theo từ khoá, bộ lọc, phân trang và bảng chi tiết bên phải. Thử tìm `American Computer`, lọc `Học sinh THPT`, mở thẻ rồi nhấn Escape. Từ khoá và bộ lọc vẫn còn trên URL.
- Trang Dự án có tìm kiếm, lọc, sắp xếp và ba kiểu hiển thị. Giao diện hỗ trợ tiếng Việt và tiếng Anh.
- Mẫu ngày 17/12/2026 gồm 12 cuộc thi và 3 dự án đang hoạt động. Số đếm tính trên mẫu. Ảnh, logo dùng đường dẫn công khai của Hustly và có giao diện dự phòng. Dữ liệu không tự đồng bộ. Đã phân biệt đóng đăng ký với hạn nộp bài cho [MIT](https://www.mit50kvn.org.vn/rules.php?lang=en) và [HIR](https://hawc-register.paperform.co/). Kiểm tra thể lệ trước khi sử dụng các mốc trên thẻ.
- Các thao tác cần tài khoản dẫn tới Hustly. Ô đề xuất chỉ hiển thị thông báo tại trình duyệt. Nhánh này không xử lý đăng nhập, không gửi biểu mẫu, không gọi API AI và không cần khóa. Hồ sơ nâng cấp và HCORE nằm ở nhánh khác.

## Chạy local

Yêu cầu Node.js 24 và npm. Nếu dùng nvm, chạy `nvm install` và `nvm use`.

```bash
npm ci
npm run dev
```

`npm run check` kiểm tra định dạng, ESLint, TypeScript và build. `npm run preview` phục vụ bản build trong `dist/`.

Chạy `npm run test:ui` để kiểm tra bằng Playwright ở 320, 390, 768, 1024 và 1440 px. Nếu máy chưa có Chromium cho Playwright, chạy `npx playwright install chromium`. Bài kiểm tra chặn yêu cầu ra ngoài và xác nhận thao tác tìm, lọc, xem chi tiết, tải lại, đổi ngôn ngữ và xem dự án.

## CI và triển khai

- Mở PR công việc vào `dev`. Khi phát hành, mở PR từ `dev` vào `main`. GitHub Actions kiểm tra luồng PR và chạy `npm run check` trên PR và các lần cập nhật `dev` hoặc `main`. Xem [quy ước nhánh và PR](CONTRIBUTING.md).
- Theo [quy ước của nhóm](CONTRIBUTING.md), chờ một người review và job **Project checks** xanh trước khi merge. [Workflow](.github/workflows/ci.yml) kiểm tra tên nhánh và hướng PR, chạy `npm ci` và `npm run check`. Chạy riêng `npm run test:ui` khi thay đổi giao diện.
- Khi sẵn sàng host, import repo qua [Vercel Git integration](https://vercel.com/docs/git) và đặt Production Branch là `main`. Repo đã khai báo framework Vite, build `npm run build`, đầu ra `dist/` và rewrite để mở trực tiếp các route SPA.
- Sau khi liên kết, nhánh tính năng tạo Preview và cập nhật `main` tạo Production. Với repo private trên Vercel Hobby, tác giả commit phải là chủ dự án Hobby. Xem [điều kiện triển khai từ repo private](https://vercel.com/docs/deployments/troubleshoot-project-collaboration) nếu nhiều thành viên cần Preview.

## Mốc nộp demo

Booklet ghi hạn nộp 23:59 ngày 19/12/2026. Prototype cần bấm qua được flow chính và mở được đến hết 20/12. Thư mục nộp có founder memo tối đa một trang A4 và video tối đa ba phút. Ghi link prototype và link repo public nếu có ngay đầu memo. [Booklet](https://drive.google.com/file/d/135t2lWH7wPybwoQftn5X1wxTCDIu8hdI/view)
