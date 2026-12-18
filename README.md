# OOPS! · Hack@Hustly 2026

Prototype React, TypeScript và Vite của đội OOPS! cho Hack@Hustly 2026.

## Phạm vi

- Trang chủ có tìm kiếm tiếng Việt và tiếng Anh, bộ lọc, phân trang, bảng chi tiết và tổng quan kết quả. Thử tìm `American Computer`, lọc `Học sinh THPT`, mở thẻ rồi nhấn Escape. Từ khoá và bộ lọc vẫn còn trên URL.
- Trang Dự án có tìm kiếm, lọc, sắp xếp và ba kiểu hiển thị. Thao tác tạo dự án và đăng nhập dẫn đến Hustly. Ô đề xuất cuộc thi chạy trên trình duyệt.
- Hồ sơ, kết nối, hoạt động và điểm O-Rank dùng dữ liệu minh hoạ. Danh mục gồm 11 cuộc thi lấy mẫu và một mục thử nghiệm. Trang Dự án dùng ba bản ghi mẫu.

## Chạy local

Yêu cầu Node.js 24 và npm. Nếu dùng nvm, chạy `nvm install` và `nvm use`.

```bash
npm ci
npm run dev
```

`npm run check` kiểm tra định dạng, ESLint, TypeScript và build. `npm run preview` phục vụ bản build trong `dist/`.

Chạy `npm run test:ui` để kiểm tra giao diện bằng Playwright ở 320, 390, 768, 1024, 1366 và 1440 px. Nếu máy chưa có Chromium cho Playwright, chạy `npx playwright install chromium`. Các bài kiểm tra chặn yêu cầu ra ngoài, dùng tóm tắt theo quy tắc và kiểm tra cả hồ sơ, tìm kiếm và trang Dự án.

## CI và triển khai

- Mở PR công việc vào `dev`. Khi phát hành, mở PR từ `dev` vào `main`. GitHub Actions kiểm tra luồng PR và chạy `npm run check` trên PR và các lần cập nhật `dev` hoặc `main`. Xem [quy ước nhánh và PR](CONTRIBUTING.md).
- Theo [quy ước của nhóm](CONTRIBUTING.md), chờ một người review và job **Project checks** xanh trước khi merge. [Workflow](.github/workflows/ci.yml) kiểm tra tên nhánh và hướng PR, chạy `npm ci` và `npm run check`. Chạy riêng `npm run test:ui` khi thay đổi giao diện.
- Khi sẵn sàng host, import repo qua [Vercel Git integration](https://vercel.com/docs/git) và đặt Production Branch là `main`. Repo đã khai báo framework Vite, build `npm run build`, đầu ra `dist/` và rewrite để mở trực tiếp các route SPA.
- Sau khi liên kết, nhánh tính năng tạo Preview và cập nhật `main` tạo Production. Với repo private trên Vercel Hobby, tác giả commit phải là chủ dự án Hobby. Xem [điều kiện triển khai từ repo private](https://vercel.com/docs/deployments/troubleshoot-project-collaboration) nếu nhiều thành viên cần Preview.

## Mốc nộp demo

Hạn đăng ký [HACK@HUSTLY](https://www.hustlyspace.com/c/6Egf9ne6yu) là ngày 13/12/2026. Các đội đã đăng ký cần nộp bài trước 21:00 ngày 19/12/2026 (giờ Việt Nam). Prototype cần bấm qua được flow chính và mở được đến hết 20/12. Thư mục nộp có founder memo tối đa một trang A4 và video tối đa ba phút. Ghi link prototype và link repo public nếu có ngay đầu memo. [Booklet Final, trang 6 và 10](https://drive.google.com/file/d/1c0gS0M9x1d6NrGTUlyJoeAMXlENXf0Ih/view?usp=sharing)

## Tìm kiếm và hồ sơ

[Hướng dẫn demo và phạm vi bàn giao](docs/SON_HANDOFF.md) mô tả cách thử tìm kiếm, thành tích, kết nối và liên hệ bằng dữ liệu mẫu.

| Lệnh                                           | Mục đích                                                                                                                                                         |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                  | Phát triển và tóm tắt theo quy tắc nếu chưa đặt biến môi trường.                                                                                                 |
| `npm run dev:ai`                               | Chạy demo với Gemini khi có `GEMINI_API_KEY`.                                                                                                                    |
| `npm run build && npm run start:ai`            | Chạy bản build cùng API tại http://127.0.0.1:8080. Dùng `npm start` cho cấu hình mặc định.                                                                       |
| `npm run build:preview`                        | Tạo tệp `dist-preview/OOPS-Hustly.html` có thể mở trực tiếp khi ngoại tuyến. Tóm tắt theo quy tắc.                                                               |
| `npm test && npm run smoke && npm run test:ui` | Kiểm thử logic, dựng các trang, kiểm tra tương tác bằng Chromium và axe-core. Nếu máy thiếu Chromium cho Playwright, cài bằng `npx playwright install chromium`. |

Máy chủ đọc `HOST` và `PORT`. Chỉ đặt `TRUST_PROXY=1` sau proxy tin cậy có ghi lại địa chỉ IP. Trình duyệt gửi từ khoá, ngôn ngữ, chế độ gợi ý, tổng số kết quả và mã cuộc thi tới `POST /api/ai-overview`. Nếu để trống `VITE_API_BASE_URL`, API chạy cùng địa chỉ với giao diện. Nếu dùng máy chủ khác, cần HTTPS và cấu hình CORS của máy chủ đó.

Thêm `GEMINI_API_KEY` vào `.env.local` hoặc biến server của môi trường triển khai. Mặc định sử dụng `gemini-3.5-flash-lite` khi có khóa, đặt `GEMINI_MODEL` để đổi model. Chọn project Gemini Free Tier nếu muốn sử dụng quota miễn phí. Đặt `AI_PROVIDER=rules` để dùng đề và gợi ý có sẵn. Chế độ Anthropic hiện có vẫn dùng `AI_PROVIDER=anthropic`, `AI_MODEL` và `ANTHROPIC_API_KEY`.

Bài test **Lộ trình cá nhân hóa** ở `/roadmap` có đề mẫu Khoa học dữ liệu Intern. Gemini chọn đề và đề xuất bài thực hành khi API sẵn sàng. CV PDF/TXT hoặc văn bản dán vào được đọc tại trình duyệt. Yêu cầu AI chỉ chứa nhóm kỹ năng và lựa chọn lộ trình.

Danh mục lấy từ [Hustly](https://www.hustlyspace.com/) ngày 17/12/2026. Mẫu phân biệt hạn đăng ký với hạn nộp bài, bao gồm MIT $50K Vietnam và HIR Academic Writing Contest. Các mốc ngày không xác nhận giờ đóng đơn. Xem nguồn trước khi đăng ký.
