# OOPS! · Hack@Hustly 2026

Nền React + TypeScript cho prototype web của đội OOPS!. Khi triển khai, dựng flow chính bằng mã và giao diện do đội xây dựng, với dữ liệu công khai phù hợp hoặc dữ liệu giả lập.

## Chạy local

Yêu cầu Node.js 24 và npm. Nếu dùng nvm, chạy `nvm install` và `nvm use`.

```bash
npm ci
npm run dev
```

`npm run check` kiểm tra định dạng, ESLint, TypeScript và build. `npm run preview` phục vụ bản build trong `dist/`. Khi cần gọi backend, sao chép `.env.example` thành `.env.local` và điền URL công khai của API đội quản lý.

## CI và triển khai

- Mở PR công việc vào `dev`. Khi phát hành, mở PR từ `dev` vào `main`. GitHub Actions kiểm tra luồng PR và chạy `npm run check` trên PR và các lần cập nhật `dev` hoặc `main`. Xem [quy ước nhánh và PR](CONTRIBUTING.md).
- Khi gói GitHub của repo hỗ trợ branch protection, yêu cầu PR, một review và job **Project checks** trước khi merge vào `dev` hoặc `main`.
- Khi sẵn sàng host, import repo qua [Vercel Git integration](https://vercel.com/docs/git) và đặt Production Branch là `main`. Repo đã khai báo framework Vite, build `npm run build`, đầu ra `dist/` và rewrite để mở trực tiếp các route SPA.
- Sau khi liên kết, nhánh tính năng tạo Preview và cập nhật `main` tạo Production. Với repo private trên Vercel Hobby, tác giả commit phải là chủ dự án Hobby. Xem [điều kiện triển khai từ repo private](https://vercel.com/docs/deployments/troubleshoot-project-collaboration) nếu nhiều thành viên cần Preview.
- Nếu dùng backend VPS, cấp HTTPS, cấu hình CORS cho các origin demo cần dùng, và đặt `VITE_API_BASE_URL` trong môi trường Preview hoặc Production tương ứng.

## Mốc nộp demo

Booklet ghi hạn nộp 23:59 ngày 19/12/2026. Prototype cần bấm qua được flow chính và mở được đến hết 20/12. Thư mục nộp có founder memo tối đa một trang A4 và video tối đa ba phút. Ghi link prototype và link repo public nếu có ngay đầu memo. [Booklet](https://drive.google.com/file/d/135t2lWH7wPybwoQftn5X1wxTCDIu8hdI/view)
