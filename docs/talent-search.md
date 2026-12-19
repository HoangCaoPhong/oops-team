# Tìm ứng viên phía máy chủ (Enterprise)

`POST /api/talent-search` lọc hồ sơ ứng viên cho doanh nghiệp đã được duyệt. Bản này **đóng kín**: mọi lời gọi nhận `503` cho tới khi máy chủ được nối với một bước kiểm phiên đăng nhập có thật và một nguồn hồ sơ đáng tin. Hiện chưa có nơi nào nối hai thứ đó, nên bản chạy trên Vercel, `npm start` hay `npm run dev` đều trả `503`.

## Phạm vi

- Chỉ lọc theo điều kiện người tuyển dụng tự chọn. Không xếp hạng, không chấm điểm, không gợi ý nên tuyển ai. Kết quả sắp theo mã hồ sơ (`handle`), không theo O-Rank, thành tích hay hoạt động.
- Không đọc hồ sơ mẫu trong `src/data`. Hồ sơ có trường `demo` mang bất kỳ giá trị nào ngoài `false` đều bị loại.
- Không gửi lời mời, không liên hệ ứng viên, không gọi dịch vụ bên ngoài.

## Yêu cầu

Thân JSON tối đa 8.000 byte, đủ cho mọi trường ở mức tối đa. Chỉ nhận các trường sau. Trường lạ, sai kiểu hoặc quá dài trả `400`.

| Trường      | Kiểu                            | Ý nghĩa                                                                                                                                                              |
| ----------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `query`     | chuỗi, tối đa 100 ký tự         | Mọi từ phải khớp tên, khu vực, kỹ năng hoặc tên thành tích đã duyệt. Từ từ 3 ký tự khớp phần đầu một từ (`java` khớp `JavaScript`); từ ngắn hơn phải khớp nguyên từ. |
| `location`  | chuỗi, tối đa 80 ký tự          | Khớp nguyên cụm, không phân biệt hoa thường và dấu.                                                                                                                  |
| `skills`    | tối đa 10 chuỗi, mỗi chuỗi ≤ 40 | Hồ sơ phải có đủ mọi kỹ năng.                                                                                                                                        |
| `anySkills` | tối đa 10 chuỗi, mỗi chuỗi ≤ 40 | Hồ sơ có ít nhất một kỹ năng. Giao diện có thể đổi một vị trí tuyển dụng thành danh sách này.                                                                        |
| `page`      | số nguyên 1–1000                | Số trang, mỗi trang 20 hồ sơ.                                                                                                                                        |

Kỹ năng so nguyên cụm: `C`, `C+`, `C++` và `C#` là bốn kỹ năng khác nhau. `Node.js`, `nodejs` và `node js` là một. `back-end` và `backend` là một.

## Phản hồi

`200` trả `{ candidates, total, page, pageSize }`. Mỗi hồ sơ chỉ có `handle`, `name`, `location`, `skills` và `results` (`title`, `result`, `year`). Không có email, liên hệ, trường học, điểm hay trường nào khác mà nguồn gửi kèm.

## Thứ tự kiểm

| Bước | Điều kiện                                                      | Không đạt    |
| ---- | -------------------------------------------------------------- | ------------ |
| 1    | Phương thức `POST`                                             | `405`        |
| 2    | Máy chủ đã nối bước kiểm phiên và nguồn hồ sơ                  | `503`        |
| 3    | `Content-Type: application/json`                               | `415`        |
| 4    | Thân tối đa 8.000 byte, JSON hợp lệ, đúng trường               | `413`, `400` |
| 5    | Bước kiểm phiên trả lời trong hạn, không lỗi                   | `503`        |
| 6    | Đã đăng nhập, có `subject`, phiên còn hạn                      | `401`        |
| 7    | Được phép dùng tính năng, đã xác minh nguồn gọi, có mã tổ chức | `403`        |
| 8    | Nguồn hồ sơ trả một mảng trong thời hạn còn lại                | `503`        |
| 9    | Phiên chưa hết hạn trong lúc chờ nguồn                         | `401`        |

Một đồng hồ 5 giây bao cả việc đọc thân, kiểm phiên và tải hồ sơ. Thân gửi chưa xong khi hết giờ nhận `408` (máy chủ Node đóng kết nối). Yêu cầu đã bị hủy trước khi xử lý nhận `499`. Mọi phản hồi có `Cache-Control: no-store`. Lỗi không kèm chi tiết từ bước kiểm phiên hay từ nguồn.

## Nối khi đã có phiên và nguồn thật

Chỉ phần khởi tạo của máy chủ được gọi `createTalentSearchHandlers({ enabled: true, verify, source })`, rồi dùng các handler nó trả về thay cho bản đóng kín.

- `verify(request, signal, bodySha256)` được gọi giống bước kiểm phiên của AI Summary (`bodySha256` là SHA-256 của thân yêu cầu) và trả `{ authenticated, authorized, originVerified, subject, organization, expiresAt }`, tức cùng dạng kết quả, thêm `organization`. Việc quyết định `authorized` (doanh nghiệp đã được duyệt chưa, gói nào được dùng) thuộc phần phiên và quyền, không nằm trong module này. Không header hay trường nào trong thân được coi là danh tính, tổ chức hay sự đồng ý.
- `source.list({ organization, signal })` trả mảng hồ sơ dạng `{ handle, name, location, skills, results, openToRecruiters }`. Chỉ hồ sơ có `openToRecruiters === true` được hiện. `results` phải là thành tích đã được duyệt, và nguồn chịu trách nhiệm việc duyệt. Các bản ghi trùng `handle` (không phân biệt hoa thường) đều bị ẩn, kể cả khi một bản không bật hiển thị.

## Còn chờ trước khi mở

- Phiên đăng nhập và phân quyền doanh nghiệp, kèm quyết định doanh nghiệp nào, gói nào được tìm ứng viên.
- Nguồn hồ sơ thật có cờ ứng viên tự bật hiển thị cho nhà tuyển dụng, và quy trình duyệt thành tích.
- Xác nhận danh sách trường được hiện cho nhà tuyển dụng. Bản này dùng đúng các trường trang Enterprise demo đang hiện.
- Giới hạn tần suất gọi và nhật ký truy cập: chưa có con số và thời hạn lưu. Khi chưa có, một tài khoản được mở có thể lật hết các trang để xem mọi hồ sơ đã bật hiển thị.
- Giao diện: trang Enterprise demo (PR #32) còn lọc trong trình duyệt trên hồ sơ giả. Khi nối API, trang cần báo đúng `401`, `403` và `503`, không thay bằng dữ liệu mẫu.

## Liên quan PR #32

`searchTerms` và `matchesTerm` theo cùng quy tắc tách từ với `findCandidates` trong `src/features/enterprise/recruitment.ts` của PR #32. Sau khi PR #32 vào `dev`, file đó có thể import hai hàm này từ `server/talent.mjs` để chỉ còn một bản quy tắc.

## Kiểm thử

`node --test scripts/talent-search.test.mjs` chạy 20 ca với hồ sơ và phiên giả, không cần mạng ngoài máy.
