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

## Tìm kiếm và hồ sơ

[Hướng dẫn demo và phạm vi bàn giao](docs/SON_HANDOFF.md) mô tả cách thử tìm kiếm, thành tích, kết nối và liên hệ bằng dữ liệu mẫu.

| Lệnh                                           | Mục đích                                                                                                                                                         |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                  | Phát triển và tóm tắt theo quy tắc nếu chưa đặt biến môi trường.                                                                                                 |
| `npm run dev:ai`                               | Gọi Ollama tại 127.0.0.1 trên máy chủ, cổng 11434. Cần có sẵn `qwen2.5:7b`.                                                                                      |
| `npm run build && npm run start:ai`            | Chạy bản build cùng API tại http://127.0.0.1:8080. Dùng `npm start` cho cấu hình mặc định.                                                                       |
| `npm run build:preview`                        | Tạo tệp `dist-preview/OOPS-Hustly.html` có thể mở trực tiếp khi ngoại tuyến. Tóm tắt theo quy tắc.                                                               |
| `npm test && npm run smoke && npm run test:ui` | Kiểm thử logic, dựng các trang, kiểm tra tương tác bằng Chromium và axe-core. Nếu máy thiếu Chromium cho Playwright, cài bằng `npx playwright install chromium`. |

Máy chủ đọc `HOST` và `PORT`. Chỉ đặt `TRUST_PROXY=1` sau proxy tin cậy có ghi lại địa chỉ IP. Trình duyệt gửi từ khoá, ngôn ngữ, chế độ gợi ý, tổng số kết quả và mã cuộc thi tới `POST /api/ai-overview`. Nếu để trống `VITE_API_BASE_URL`, API chạy cùng địa chỉ với giao diện. Nếu dùng máy chủ khác, cần HTTPS và cấu hình CORS của máy chủ đó.

Mặc định không gọi nhà cung cấp bên ngoài. Chế độ Anthropic tuỳ chọn yêu cầu `AI_PROVIDER=anthropic`, `AI_MODEL` và `ANTHROPIC_API_KEY` ở máy chủ. Dịch vụ này có thể tính phí. Không đặt khoá vào biến `VITE_*`. Dữ liệu hồ sơ lưu tại trình duyệt, không đưa vào ngữ cảnh AI.

Danh mục lấy từ [Hustly](https://www.hustlyspace.com/) ngày 17/12/2026. Liên kết và ngày đăng ký của 9 cuộc thi đang mở đã được đối chiếu trên trang công khai. Các mốc ngày không xác nhận giờ đóng đơn. Xem nguồn trước khi đăng ký.
