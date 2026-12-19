# Lời mời tuyển dụng phía máy chủ (B2B, mục E4)

Rà ngày 19/12/2026. Mục E4 của gói doanh nghiệp: cho phép liên hệ ứng viên để tuyển dụng. Lát này chỉ **ghi nhận** lời mời ở máy chủ. Không gửi email, tin nhắn hay thông báo nào; mọi lời mời có `delivery: "not-sent"`.

**Trạng thái:** đóng kín. Bản mặc định của `/api/recruitment-invitations` trả `503 not_enabled` cho mọi yêu cầu và không đọc hay lưu gì. Chỉ bật được khi máy chủ cung cấp đủ bốn thứ ở mục "Bật lên" bên dưới.

## Gọi API

`POST /api/recruitment-invitations`, `Content-Type: application/json`, thân tối đa 8 KB.

| Hành động | Thân yêu cầu                                                                       | Trả về                                                                            |
| --------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Tạo       | `{ "action": "create", "candidate": "<handle>", "position": "…", "message": "…" }` | `201` lời mời mới; `200` kèm `replayed: true` nếu gửi lại đúng nội dung cũ        |
| Xem       | `{ "action": "list" }`                                                             | `200 { invitations, total }`, mới nhất trước, tối đa 100 lời mời của tổ chức mình |

Mỗi lời mời trả về: `id`, `candidate`, `position`, `message`, `createdAt`, `status: "recorded"`, `delivery: "not-sent"`.

Lỗi: `400` (trường lạ, sai kiểu, nội dung không hợp lệ, có thông tin liên hệ), `401` (chưa đăng nhập, hết phiên), `403` (không có quyền, chưa xác minh tổ chức, nguồn gốc chưa kiểm), `404 candidate_unavailable`, `409 already_invited`, `413`, `415`, `429 rate_limited` kèm `Retry-After`, `503` (đóng kín hoặc phụ thuộc lỗi).

## Quy tắc đã áp và nguồn

- Chỉ ứng viên có hồ sơ thật và **tự bật** nhận lời mời (`openToRecruiters: true`) mới nhận được lời mời. Hồ sơ `demo: true` luôn bị từ chối, nên dữ liệu mẫu không thể lọt vào bản thật. Hồ sơ không tồn tại, chưa đồng ý hay là hồ sơ mẫu đều trả cùng một `404`. Nguồn: tab business plan, "chỉ liên hệ ứng viên đã đồng ý".
- Mỗi tổ chức gửi tối đa một lời mời cho một ứng viên. Bấm hai lần không tạo trùng. Nguồn: form lời mời của trang Enterprise (PR #32) chỉ cho một lời mời mỗi ứng viên.
- Lời mời tối đa 500 ký tự, theo form của PR #32. Vị trí tối đa 80 ký tự, một dòng.
- Chặn email và số điện thoại trong vị trí và lời mời, kể cả chữ số toàn chiều rộng. Nguồn: lưu ý "không nhập thông tin cá nhân" của PR #32 và tiêu chí kiểm nội dung ở máy chủ trong bản bàn giao B2B.
- Chỉ tổ chức đã được duyệt xác minh mới tạo hoặc xem lời mời; tổ chức chỉ thấy lời mời của chính mình. Tổ chức lấy từ phiên, không lấy từ thân yêu cầu.
- Không lưu mã người gửi gốc, chỉ lưu SHA-256 của mã đó, giống cổng tóm tắt AI.

## Bật lên

Chỉ phần ghép nối phía máy chủ được gọi `createRecruitmentHandlers({ enabled: true, verify, candidates, store, limit })`. Thiếu một thứ là vẫn đóng.

- `verify(request, signal, bodySha256, { action })`: lớp phiên và quyền thành viên trả `authenticated`, `authorized`, `originVerified`, `organizationVerified`, `subject`, `organization`, `expiresAt` và `sessionId`. Dựng bằng `createMemberVerify({ auth, capability: 'canInviteCandidates' })` từ cùng cổng phiên với điều phối, xem [phiên và thành viên dùng chung](b2b-access.md).
- `candidates.get(handle, signal)`: nguồn hồ sơ thật, trả `{ handle, openToRecruiters, demo? }` hoặc `null`.
- `store.atomic(organization, update, { sessionId, subjectId })`: một bản ghi bền cho mỗi tổ chức; đọc, lấy giờ của kho, đọc ảnh chụp quyền theo khóa phiên và ghi trong một giao dịch; bản ghi chưa có thì trả `null`; lỗi thì ném. E4 kiểm lại quyền trên ảnh chụp đó trước commit; thu hồi trước commit trả `401` hoặc `403` và không ghi.
- `limit: { max, windowMs }`: giới hạn số lời mời mỗi tổ chức trong một khoảng thời gian. Không có số mặc định.

## Chưa có, cần chốt trước khi bật

1. Nhà cung cấp phiên và nguồn thành viên (D1, D2 trong [phiên và thành viên dùng chung](b2b-access.md)), gồm ai trong tổ chức có `canInviteCandidates`.
2. Kho hồ sơ thật có công tắc đồng ý nhận lời mời do chính ứng viên bật.
3. Kho lưu bền cho lời mời, chung giao dịch với nguồn thành viên (D3), thời gian giữ và cách xoá lời mời (có tên, nội dung gửi ứng viên).
4. Con số giới hạn gửi và ai kiểm duyệt nội dung (R7).
5. Gói nào được liên hệ ứng viên; gói đã chọn nhưng chưa trả tiền có mở tính năng này không (R6, G5).
6. Kho xác minh doanh nghiệp (E1) để có `organizationVerified`; tổ chức bị thu hồi thì lời mời cũ ra sao (R4). Hiện tổ chức chưa duyệt hay bị thu hồi không tạo và cũng không xem được.
7. Có cho phép mời lại sau khi ứng viên từ chối, hay doanh nghiệp để lại thông tin liên hệ trong lời mời không. Hiện cả hai đều bị chặn.
8. Phía ứng viên nhận, đồng ý, từ chối và kênh thông báo (R10). Chưa có thì lời mời chỉ ở trạng thái đã ghi nhận.
9. Trang Enterprise (PR #32) gọi API này thay cho bản mô phỏng trong trình duyệt.

## Kiểm thử

`node --test scripts/recruitment.test.mjs scripts/b2b-access.test.mjs` chạy trên Node thuần, không cần cài gói, chỉ dùng hồ sơ và phiên giả.
