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
| `npm run dev`                                  | Chạy Vite với API tóm tắt theo quy tắc nếu chưa chọn nhà cung cấp.                                                                                               |
| `npm run dev:ai`                               | Chạy demo với Gemini khi có `GEMINI_API_KEY`.                                                                                                                    |
| `npm run build && npm run start:ai`            | Chạy bản build cùng API tại http://127.0.0.1:8080. Dùng `npm start` cho cấu hình mặc định.                                                                       |
| `npm run build:preview`                        | Tạo tệp `dist-preview/OOPS-Hustly.html` có thể mở trực tiếp khi ngoại tuyến. Tóm tắt theo quy tắc.                                                               |
| `npm test && npm run smoke && npm run test:ui` | Kiểm thử logic, dựng các trang, kiểm tra tương tác bằng Chromium và axe-core. Nếu máy thiếu Chromium cho Playwright, cài bằng `npx playwright install chromium`. |

Máy chủ Node đọc `HOST` và `PORT`. Trình duyệt gửi từ khoá, ngôn ngữ, chế độ gợi ý, tổng số kết quả và mã cuộc thi tới `POST /api/ai-overview`. Cả chế độ quy tắc và AI đều yêu cầu `Content-Type: application/json` (thiếu hoặc sai trả về `415`). API chỉ nhận các trường `query`, `ids`, `total`, `lang` và `related`. Trường lạ hoặc `related` không phải boolean trả về `400`. Nếu để trống `VITE_API_BASE_URL`, API chạy cùng địa chỉ với giao diện. Nếu dùng máy chủ khác, cần HTTPS và cấu hình CORS của máy chủ đó.

Mặc định, AI Summary và Lộ trình dùng quy tắc có sẵn. Chỉ đặt `GEMINI_API_KEY` trên máy chủ chưa bật Gemini. Để chọn Gemini, đặt thêm `AI_PROVIDER=gemini` hoặc chạy `npm run dev:ai` hay `npm run start:ai`. Hai lệnh này đặt sẵn `AI_PROVIDER=gemini`. Model mặc định là `gemini-3.5-flash-lite`, có thể đổi bằng `GEMINI_MODEL`. Để dùng quy tắc, chạy `npm run dev` hoặc `npm start` với `AI_PROVIDER=rules`. Lộ trình vẫn hỗ trợ `AI_PROVIDER=anthropic`, `AI_MODEL` và `ANTHROPIC_API_KEY`.

Bản demo AI Summary chỉ lưu giới hạn và thời gian chờ trong bộ nhớ của từng máy chủ đang chạy. Khởi động lại sẽ mất trạng thái này. Các tiến trình không chia sẻ hạn mức. Ứng dụng không kiểm tra tài khoản có được miễn phí hay không.

Bài test **Lộ trình cá nhân hóa** ở `/roadmap` mặc định dùng đề mẫu Khoa học dữ liệu Intern. Khi được bật, AI có thể chọn câu hỏi và gợi ý bài thực hành. Nội dung CV, tên và tuổi chỉ dùng trong phiên trình duyệt hiện tại. Bản trực tuyến gửi ngôn ngữ, nhóm nghề, nhóm kỹ năng, lựa chọn học tập và các kỹ năng ưu tiên đến máy chủ, kể cả khi dùng quy tắc.

Danh mục lấy từ [Hustly](https://www.hustlyspace.com/) ngày 17/12/2026. Xem [nguồn và trạng thái từng mốc](docs/deadlines.md) đã rà ngày 19/12/2026. Hạn đăng ký, dự thi và nộp bài được hiển thị riêng. Khi thiếu giờ đóng, kiểm tra lại với ban tổ chức.
