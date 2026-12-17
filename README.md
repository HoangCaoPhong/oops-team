# OOPS! · Hack@Hustly 2026

Nền React + TypeScript cho prototype web của đội OOPS!. Biên bản đề xuất các phần như bản đồ cuộc thi, HCORE, tổng quan kết quả tìm kiếm và hồ sơ người dùng. Khi triển khai, dựng flow chính bằng mã và giao diện do đội xây dựng, với dữ liệu công khai phù hợp hoặc dữ liệu giả lập.

## Chạy local

Yêu cầu Node.js 24 và npm. Nếu dùng nvm, chạy `nvm install` và `nvm use`.

```bash
npm ci
npm run dev
```

`npm run check` kiểm tra định dạng, ESLint, TypeScript và build. `npm run preview` phục vụ bản build trong `dist/`. Khi cần gọi backend, sao chép `.env.example` thành `.env.local` và điền URL công khai của API đội quản lý.

## CI và triển khai

- GitHub Actions kiểm tra tên nhánh khi mở PR vào `main`, rồi chạy `npm ci` và `npm run check`. Mỗi lần cập nhật `main`, CI chạy lại các kiểm tra mã nguồn. Xem [quy ước nhánh và PR](CONTRIBUTING.md).
- Khi repo hỗ trợ branch protection, đặt `main` phải qua PR, một review và job **Project checks**. Khi tính năng này chưa có trên gói hiện tại, nhóm áp dụng quy ước review khi merge.
- Khi sẵn sàng host, import repo qua [Vercel Git integration](https://vercel.com/docs/git) và đặt Production Branch là `main`. Repo đã khai báo framework Vite, build `npm run build`, đầu ra `dist/` và rewrite để mở trực tiếp các route SPA.
- Sau khi liên kết, nhánh tính năng tạo Preview và cập nhật `main` tạo Production. Với repo private trên Vercel Hobby, tác giả commit phải là chủ dự án Hobby. Xem [điều kiện triển khai từ repo private](https://vercel.com/docs/deployments/troubleshoot-project-collaboration) nếu nhiều thành viên cần Preview.
- Nếu dùng backend VPS, cấp HTTPS, cấu hình CORS cho các origin demo cần dùng, và đặt `VITE_API_BASE_URL` trong môi trường Preview hoặc Production tương ứng.

## Mốc nộp demo

Nhóm đặt mốc nội bộ 21:00 ngày 19/12/2026. Booklet ghi hạn chính thức 23:59 cùng ngày. Prototype cần bấm qua được flow chính và mở được đến hết 20/12. Thư mục nộp có founder memo tối đa một trang A4 và video tối đa ba phút. Ghi link prototype và link repo public nếu có ngay đầu memo. [Biên bản họp](https://docs.google.com/document/d/1mvHJZGEkOzF3l1WgwO9qCtY-Tq7tmMPpucaw0gzt_Hg/edit?tab=t.0) · [Booklet](https://drive.google.com/file/d/135t2lWH7wPybwoQftn5X1wxTCDIu8hdI/view)
