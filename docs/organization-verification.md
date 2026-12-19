# Yêu cầu xác minh tổ chức phía máy chủ (B2B)

Rà ngày 19/12/2026. Lát này cho một tổ chức (Organizer hoặc Enterprise) **gửi yêu cầu** xác minh và xem trạng thái của yêu cầu đó. Nó chỉ ghi nhận yêu cầu. Nó không tự duyệt, không cấp tích xanh, không đổi quyền truy cập và không gửi thông báo nào. Mọi yêu cầu có `review: "human-required"`, `evidence: "not-collected"`, `notifications: "not-sent"`.

**Trạng thái:** đóng kín. Bản mặc định của `/api/organization-verification` trả `503 not_enabled` cho mọi yêu cầu và không đọc hay lưu gì. Chỉ bật được khi máy chủ cung cấp đủ ba thứ ở mục "Bật lên" bên dưới. Không có biến môi trường nào mở được nó.

## Gọi API

`POST /api/organization-verification`, `Content-Type: application/json`, thân tối đa 8 KB.

| Hành động      | Thân yêu cầu                                                                  | Trả về                                                                                                                     |
| -------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Gửi yêu cầu    | `{ "action": "submit", "kind": "club", "name": "…", "website": "https://…" }` | `201 { request }`; `200` kèm `replayed: true` nếu gửi lại đúng nội dung cũ; `409 request_exists` kèm `request.id` nếu khác |
| Xem trạng thái | `{ "action": "status" }`                                                      | `200 { status, request, decision }`                                                                                        |

- `kind`: `company`, `club`, `school`, `association` hoặc `other`.
- `website` không bắt buộc. Không có thì bỏ hẳn trường, đừng gửi `null`.
- `status`: `not-submitted`, `pending-review`, `verified` hoặc `rejected`. Hai giá trị cuối chỉ có khi người duyệt đã ghi quyết định ở nguồn quyết định; khi đó `decision` có `outcome` và `decidedAt`.
- Mỗi yêu cầu trả về: `id`, `kind`, `name`, `website`, `side`, `submittedAt`, `review`, `evidence`, `notifications`. Không có trường huy hiệu, tích xanh hay `organizationVerified`.

Lỗi: `400` (`invalid_request` khi thiếu hoặc thừa trường, `invalid_kind`, `invalid_name`, `invalid_website`, `personal_data_not_allowed`, JSON hỏng), `401 unauthenticated`, `403 forbidden`, `405`, `408 interrupted`, `409 request_exists`, `413`, `415`, `503` (`not_enabled` khi đóng kín, `unavailable` khi phụ thuộc lỗi hoặc dữ liệu hỏng).

## Quy tắc đã áp

- Tổ chức và phía (`organizer` hoặc `enterprise`) lấy từ phiên, không lấy từ thân yêu cầu. Gửi kèm `organizationVerified`, `side`, `decision` hay trường lạ đều bị `400`.
- Tổ chức chưa xác minh vẫn gửi được, vì đó là mục đích của lát này. Module không đọc và không đặt `organizationVerified`.
- Tên 1 đến 120 ký tự, phải có chữ hoặc số; chặn ký tự điều khiển, ký tự định dạng ẩn và vùng ký tự riêng. Website chỉ nhận `https`, chỉ giữ phần gốc (không cổng, đường dẫn, truy vấn, IP hay thông tin đăng nhập). Máy chủ không truy cập website đó.
- Chặn email, số điện thoại và dãy số dài trong tên và website, kể cả chữ số toàn chiều rộng. Không có ô ghi chú và không nhận giấy tờ, để chưa phải giữ dữ liệu cá nhân.
- Mỗi tổ chức một yêu cầu. Gửi lại đúng nội dung trả về yêu cầu cũ; nội dung khác bị `409`. Hai lần gửi cùng lúc chỉ tạo một bản ghi.
- Chỉ lưu SHA-256 của mã người gửi, không lưu mã gốc, giống cổng tóm tắt AI.
- Xem trạng thái chỉ đọc. Quyết định không khớp mã yêu cầu thì vẫn là đang chờ duyệt; quyết định sai dạng hoặc có ngày trước ngày gửi thì trả `503`, không đoán.

## Bật lên

Chỉ phần ghép nối phía máy chủ được gọi `createOrgVerificationHandlers({ enabled: true, verify, store, decisions })`. Thiếu một thứ là vẫn đóng.

- `verify(request, signal, bodySha256, { action })`: lớp phiên trả `authenticated`, `authorized`, `originVerified`, `subject`, `organization`, `side`, `expiresAt` và `sessionId`. Phải trả được cho tổ chức **chưa** xác minh. Dựng bằng `createMemberVerify({ auth, capability: 'canRequestVerification' })`, cờ duy nhất dùng được trước khi duyệt, xem [phiên và thành viên dùng chung](b2b-access.md).
- `store.atomic(organization, update, { sessionId, subjectId })`: một bản ghi bền cho mỗi tổ chức; đọc, lấy giờ của kho, đọc ảnh chụp quyền theo khóa phiên và ghi trong một giao dịch; bản ghi chưa có thì trả `null`; lỗi thì ném. Lát này kiểm lại quyền trên ảnh chụp đó trước commit; thu hồi trước commit trả `401` hoặc `403` và không ghi. Kho không đưa ảnh chụp thì `503`.
- `decisions.get(organization, signal)`: nguồn quyết định do người có thẩm quyền ghi, trả `{ requestId, outcome: "verified" | "rejected", decidedAt }` hoặc `null`. Lát này chỉ đọc, không ghi quyết định.

## Chưa có, cần chốt trước khi bật

1. Adapter phiên cho tổ chức chưa xác minh. Bộ xác minh ở `server/b2b-auth.mjs` chỉ nhận tổ chức đã xác minh và kết quả từ chối không kèm mã tổ chức, nên chưa dùng thẳng được. Lát này không sửa b2b-auth.
2. Ai duyệt hồ sơ xác minh, duyệt bằng công cụ nào và ghi quyết định vào đâu (R1).
3. Có thu giấy tờ chứng minh không, loại nào, lưu ở đâu, giữ bao lâu (R2). Hiện không nhận giấy tờ.
4. Kho lưu bền cho yêu cầu, thời gian giữ và cách xoá.
5. Thu hồi xác minh, và yêu cầu, gói, lời mời đang mở ra sao khi thu hồi (R4).
6. Tích xanh cần gói trả phí hay chỉ cần được duyệt (R5). Hiện không có trường nào cho tích xanh.
7. Con số giới hạn gửi và ai kiểm duyệt nội dung (R7).
8. Kênh báo kết quả cho tổ chức (R10).
9. Một tổ chức có nhiều thành viên cùng gửi hay sửa không (R3); có cho gửi lại sau khi bị từ chối hoặc sửa thông tin không. Hiện mỗi tổ chức một yêu cầu, nội dung khác bị `409`.
10. Nối kết quả xác minh vào `organizationVerified` của lời mời hay tìm ứng viên cần người có thẩm quyền duyệt. Lát này không nối.
11. Trang Organizer và Enterprise gọi API này.
12. Bộ lọc dữ liệu cá nhân chặt nên có thể chặn nhầm tên có dãy số dài.

## Kiểm thử

`node --test scripts/org-verification.test.mjs` chạy trên Node thuần, không cần cài gói, chỉ dùng dữ liệu giả.
