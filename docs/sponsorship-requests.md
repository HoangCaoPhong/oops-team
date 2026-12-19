# Yêu cầu tài trợ cuộc thi phía máy chủ (B2B)

Rà ngày 19/12/2026. Lát này cho doanh nghiệp và tổ chức cuộc thi (Organizer) **ghi nhận** một yêu cầu tài trợ cho một cuộc thi cụ thể. Chỉ ghi nhận ở máy chủ: không gửi email, tin nhắn hay thông báo; không thu tiền, không lưu số tiền và không tạo cam kết tài trợ nào. Mọi yêu cầu có `status: "recorded"`, `delivery: "not-sent"`, `payment: "none"`.

**Trạng thái:** đóng kín. Bản mặc định của `/api/sponsorship-requests` trả `503 not_enabled` cho mọi yêu cầu và không đọc hay lưu gì. Chỉ bật được khi máy chủ cung cấp đủ các thứ ở mục "Bật lên" bên dưới.

## Gọi API

`POST /api/sponsorship-requests`, `Content-Type: application/json`, thân tối đa 8 KB.

| Hành động | Thân yêu cầu                                                                                                        | Trả về                                                                            |
| --------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Tạo       | `{ "action": "create", "recipient": "<mã tổ chức>", "competition": "<mã cuộc thi>", "title": "…", "message": "…" }` | `201` yêu cầu mới; `200` kèm `replayed: true` nếu gửi lại đúng nội dung cũ        |
| Xem       | `{ "action": "list" }`                                                                                              | `200 { requests, total }`, mới nhất trước, tối đa 100 yêu cầu do tổ chức mình gửi |

Mỗi yêu cầu trả về: `id`, `recipient`, `competition`, `title`, `message`, `createdAt`, `status: "recorded"`, `delivery: "not-sent"`, `payment: "none"`.

Lỗi: `400` (trường lạ như số tiền hay tiền tệ, sai kiểu, nội dung không hợp lệ, có thông tin liên hệ), `401` (chưa đăng nhập, hết phiên), `403` (không có quyền, chưa xác minh tổ chức, nguồn gốc chưa kiểm, bên mình chưa được phép khởi tạo), `404 target_unavailable`, `405`, `408` (người gọi huỷ), `409 already_requested`, `413`, `415`, `429 rate_limited` kèm `Retry-After`, `503` (đóng kín, phụ thuộc lỗi hoặc quá hạn 10 giây).

## Quy tắc đã áp và nguồn

- Hai bên là doanh nghiệp (`enterprise`) và Organizer (`organizer`). Trang Business mô tả cả hai chiều: doanh nghiệp "tài trợ cuộc thi" và Organizer "tìm nhà tài trợ". Yêu cầu chỉ đi giữa hai bên khác nhau; không gửi cho cùng phía và không gửi cho chính mình.
- Bên nào được khởi tạo yêu cầu là quyết định sản phẩm chưa chốt, nên phải cấu hình `initiators` khi bật; không có giá trị mặc định. Bên không được phép nhận `403` trước khi máy chủ tra bất cứ thứ gì.
- Người nhận phải là tổ chức có thật, đã xác minh và đã **tự bật** nhận yêu cầu tài trợ (`acceptsSponsorshipRequests: true`). Cuộc thi phải thuộc về bên Organizer trong cặp đó. Mục `demo` luôn bị từ chối, nên dữ liệu mẫu không lọt vào bản thật. Tổ chức không tồn tại, chưa xác minh, chưa bật, là mẫu, hay cuộc thi không khớp đều trả cùng một `404`, để không dò được danh sách tổ chức.
- Không nhận trường số tiền, tiền tệ hay thanh toán. Số tiền viết trong nội dung chỉ là chữ: máy chủ không đọc, không tính và không coi là cam kết. Nguồn: yêu cầu ngày 19/12 chỉ ghi nhận nội bộ, không thu tiền hay cam kết tài trợ thật.
- Mỗi tổ chức gửi tối đa một yêu cầu cho một cặp người nhận và cuộc thi. Bấm hai lần không tạo trùng; gửi lại nội dung khác trả `409`.
- Tiêu đề tối đa 80 ký tự, một dòng; lời nhắn tối đa 500 ký tự. Chặn email, số điện thoại (kể cả chữ số toàn chiều rộng) và ký tự điều khiển hay đảo chiều. Các con số và quy tắc chặn liên hệ này mượn tạm từ lời mời tuyển dụng (E4), chưa phải chính sách đã duyệt cho tài trợ.
- Tổ chức lấy từ phiên, không lấy từ thân yêu cầu; mỗi tổ chức chỉ thấy yêu cầu của chính mình. Không lưu mã người gửi gốc, chỉ lưu SHA-256 của mã đó.
- Cả một yêu cầu (đọc thân, kiểm phiên, tra danh bạ, ghi kho) có hạn 10 giây; phiên hết hạn trong lúc tra danh bạ thì trả `401`; phụ thuộc lỗi hay chậm thì trả `503` và không ghi gì.

## Bật lên

Chỉ phần ghép nối phía máy chủ được gọi `createSponsorshipHandlers({ enabled: true, verify, directory, store, limit, initiators })`. Thiếu hoặc sai một thứ là vẫn đóng.

- `verify(request, signal, bodySha256, { action })`: lớp phiên và quyền thành viên trả `authenticated`, `authorized`, `originVerified`, `organizationVerified`, `subject`, `organization`, `side` (`enterprise` hoặc `organizer`), `expiresAt` và `sessionId`. Dựng bằng `createMemberVerify({ auth, capability: 'canManageSponsorship' })`, xem [phiên và thành viên dùng chung](b2b-access.md).
- `directory.organization(id, signal)`: danh bạ tổ chức tin cậy, trả `{ id, side, verified, acceptsSponsorshipRequests, demo? }` hoặc `null`.
- `directory.competition(id, signal)`: trả `{ id, organizer, demo? }` với `organizer` là **mã tổ chức** Organizer, hoặc `null`. `src/data/competitions.json` hiện chỉ có tên đơn vị tổ chức dạng chữ, chưa nối với mã tổ chức nào.
- `store.atomic(organization, update, { sessionId, subjectId })`: một bản ghi bền cho mỗi tổ chức gửi; đọc, lấy giờ của kho, đọc ảnh chụp quyền theo khóa phiên và ghi trong một giao dịch; bản ghi chưa có thì trả `null`; lỗi thì ném. Lát này kiểm lại quyền trên ảnh chụp đó trước commit; thu hồi trước commit trả `401` hoặc `403` và không ghi. Kho không đưa ảnh chụp thì `503`.
- `limit: { max, windowMs }`: giới hạn số yêu cầu mỗi tổ chức trong một khoảng thời gian (1 đến 10.000 yêu cầu, 1 giây đến 366 ngày). Không có số mặc định.
- `initiators`: danh sách bên được khởi tạo, ví dụ `['enterprise']`. Không có giá trị mặc định.

## Chưa có, cần chốt trước khi bật

1. Nhà cung cấp phiên và nguồn thành viên thật (D1, D2 trong [phiên và thành viên dùng chung](b2b-access.md)). Cờ `canManageSponsorship` và trường `side` đã có trong lớp quyền chung.
2. Kho xác minh tổ chức (E1) để có `organizationVerified` và `verified` của người nhận; tổ chức bị thu hồi thì yêu cầu cũ ra sao (R4).
3. Danh bạ tin cậy nối mỗi cuộc thi với mã tổ chức Organizer, cùng công tắc nhận yêu cầu tài trợ do chính tổ chức bật. Cuộc thi đã kết thúc còn nhận yêu cầu không.
4. Bên nào được khởi tạo: doanh nghiệp, Organizer hay cả hai.
5. Gói nào được gửi hay nhận yêu cầu tài trợ (R6, G5).
6. Tiền tài trợ đi thế nào (hợp đồng, hoá đơn, phí nền tảng). Lát này không có trường tiền nào và không phải cam kết.
7. Con số giới hạn gửi và ai kiểm duyệt nội dung (R7); có cho để lại thông tin liên hệ không (hiện bị chặn, mượn từ E4).
8. Hộp nhận phía người nhận và chấp nhận hay từ chối: cần thêm chỉ mục theo người nhận, vì kho hiện xếp theo tổ chức gửi. Kèm kênh thông báo (R10).
9. Kho lưu bền, thời gian giữ và cách xoá yêu cầu.
10. Giao diện gọi API này. Hiện trang Business chỉ có dòng mô tả, nhánh demo Organizer có mục "Tìm nhà tài trợ" mô phỏng.

## Kiểm thử

`node --test scripts/sponsorship.test.mjs` chạy trên Node thuần, không cần cài gói, chỉ dùng tổ chức và cuộc thi giả.
