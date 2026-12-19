# Quảng bá cuộc thi tới thí sinh phía máy chủ (Professional Organizer)

Rà ngày 19/12/2026. Gói Professional Organizer có mục quảng cáo cuộc thi tới thí sinh. Lát này chỉ **ghi nhận bản nháp chờ duyệt** ở máy chủ. Không hiển thị cho thí sinh, không gửi email, tin nhắn hay thông báo, không thu tiền. Mọi bản nháp có `status: "pending-review"`, `display: "not-displayed"`, `delivery: "not-sent"` và `billing: "not-charged"`.

**Trạng thái:** đóng kín. Bản mặc định của `/api/contest-promotions` trả `503 not_enabled` cho mọi yêu cầu và không đọc hay lưu gì. Chỉ bật được khi máy chủ cung cấp đủ ba thứ ở mục "Bật lên" bên dưới.

## Gọi API

`POST /api/contest-promotions`, `Content-Type: application/json`, thân tối đa 8 KB.

| Hành động | Thân yêu cầu                                                                                     | Trả về                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Tạo       | `{ "action": "create", "submissionId": "<UUID>", "contest": "…", "title": "…", "message": "…" }` | `201` bản nháp mới; `200` kèm `replayed: true` nếu gửi lại cùng `submissionId`, cùng nội dung |
| Xem       | `{ "action": "list" }`                                                                           | `200 { drafts, total }`, mới nhất trước, tối đa 100 bản nháp của tổ chức mình                 |

`submissionId` do trình duyệt tạo cho mỗi lần bấm gửi (`crypto.randomUUID()`), để thử lại hay bấm hai lần không tạo hai bản nháp. Mỗi bản nháp trả về `id`, `submissionId`, `contest`, `title`, `message`, `audience: "contestants"`, `createdAt`, `status`, `display`, `delivery`, `billing`.

Lỗi: `400` (trường lạ, sai kiểu, nội dung không hợp lệ, có thông tin liên hệ hoặc đường link), `401` (chưa đăng nhập, hết phiên), `403` (không có quyền, tổ chức chưa xác minh, không phải phía Organizer, nguồn gốc chưa kiểm), `405`, `408`, `409 submission_conflict` (cùng `submissionId` nhưng khác nội dung), `413`, `415`, `429 rate_limited` kèm `Retry-After`, `503` (đóng kín hoặc phụ thuộc lỗi).

## Quy tắc tạm thời, chờ nhóm chốt

- **Không nhắm mục tiêu.** Không có trường phân nhóm, vị trí, tuổi, trường học, sở thích hay danh sách người dùng. Gửi trường lạ bị từ chối `400`. Bản nháp chỉ ghi `audience: "contestants"`, tức thí sinh nói chung. Nguồn: yêu cầu ngày 19/12 không nhắm cá nhân bằng dữ liệu nhạy cảm.
- Tiêu đề tối đa 70 ký tự và nội dung tối đa 280 ký tự, theo prototype tài trợ và quảng cáo ngày 19/12. Tên cuộc thi tối đa 120 ký tự, một dòng.
- Chặn email, số điện thoại (kể cả chữ số toàn chiều rộng) và đường link có `http://`, `https://` hoặc `www.`. Tên miền trần như `example.vn` không bị phát hiện, nên người duyệt vẫn phải kiểm trước khi hiển thị.
- Chỉ tổ chức phía Organizer đã được duyệt xác minh mới tạo hoặc xem bản nháp. Tổ chức chỉ thấy bản nháp của mình. Tổ chức lấy từ phiên, không lấy từ thân yêu cầu. Doanh nghiệp chưa tạo được quảng cáo vì câu hỏi này còn mở.
- Tên cuộc thi là chữ tự do. Chưa kiểm cuộc thi có thuộc tổ chức đang gửi hay không.
- Không lưu mã người tạo gốc, chỉ lưu SHA-256 của mã đó.

## Bật lên

Chỉ phần ghép nối phía máy chủ được gọi `createPromotionHandlers({ enabled: true, verify, store, limit })`. Thiếu một thứ là vẫn đóng.

- `verify(request, signal, bodySha256, { action })`: lớp phiên và quyền thành viên trả `authenticated`, `authorized`, `originVerified`, `organizationVerified`, `side`, `subject`, `organization`, `expiresAt` và `sessionId`. `authorized` nghĩa là thành viên được quản lý quảng bá và gói của tổ chức có tính năng này. Có thể dựng từ [bộ xác minh phiên](b2b-auth.md) (`side`, `verified`, `subjectId`, `id`, `expiresAt`), nhưng quyền `canCoordinate` của điều phối chuyên gia không mặc nhiên là quyền quảng bá. Dựng bằng `createMemberVerify({ auth, capability: 'canPromoteContests' })`, xem [phiên và thành viên dùng chung](b2b-access.md).
- `store.atomic(scope, update, { sessionId, subjectId })`: một bản ghi bền cho mỗi tổ chức, `scope` là `contest-promotions:` cộng mã tổ chức; đọc, lấy giờ của kho, đọc ảnh chụp quyền theo khóa phiên và ghi trong một giao dịch; bản ghi chưa có thì trả `null`; lỗi thì ném. Lát này kiểm lại quyền trên ảnh chụp đó trước commit; thu hồi trước commit trả `401` hoặc `403` và không ghi. Kho không đưa ảnh chụp thì `503`.
- `limit: { max, windowMs }`: giới hạn số bản nháp mỗi tổ chức trong một khoảng thời gian. Không có số mặc định.

## Chưa có, cần chốt trước khi bật

1. Ai duyệt bản nháp, theo tiêu chí nào, trong bao lâu, và báo kết quả cho ban tổ chức qua đâu (R7). Chưa có thao tác duyệt, sửa hay rút bản nháp.
2. Nhãn quảng cáo khi hiển thị (ví dụ "Quảng cáo" hay "Được tài trợ"), chỗ hiển thị và tần suất.
3. Sự đồng ý của thí sinh: thí sinh có tắt được quảng bá không, quảng bá chỉ hiện trong ứng dụng hay có gửi thông báo, qua kênh nào (R10).
4. Có cho nhắm theo lĩnh vực hay khu vực của cuộc thi không. Nếu có thì dùng dữ liệu nào và cần thí sinh đồng ý ra sao. Hiện không cho nhắm.
5. Đường link được phép trỏ tới đâu, ví dụ chỉ trang cuộc thi trên Hustly.
6. Nguồn dữ liệu cuộc thi có chủ sở hữu, để kiểm cuộc thi thuộc ban tổ chức đang gửi.
7. Lớp phiên và quyền thành viên, xác minh Organizer. Tổ chức bị thu hồi thì bản nháp cũ ra sao (R4). Kiểm lại quyền trong giao dịch đã có; còn cần kho thật giữ ảnh chụp quyền nhất quán đến commit (D3).
8. Gói nào có quảng bá, gói đã chọn nhưng chưa trả tiền có mở không (R6, G5), và mô hình phí. Hiện không thu tiền.
9. Kho lưu bền, thời gian giữ và cách xoá bản nháp, con số giới hạn tạo (R7).
10. Doanh nghiệp có được tạo quảng cáo không (G2). Yêu cầu tài trợ của doanh nghiệp thuộc lát riêng.
11. Trang Organizer gọi API này thay cho bản mô phỏng trong trang.

## Kiểm thử

`node --test scripts/promotions.test.mjs` chạy trên Node thuần, không cần cài gói, chỉ dùng tổ chức và cuộc thi giả.
