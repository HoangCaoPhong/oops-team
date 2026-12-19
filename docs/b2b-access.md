# B2B · Phiên, thành viên và kho giao dịch dùng chung

**Vẫn đóng.** Mọi API B2B (tìm ứng viên, lời mời E4, quảng bá cuộc thi, tài trợ, xác minh tổ chức, điều phối chuyên gia) đều trả `503` mặc định. Bản này chỉ thêm phần nối không phụ thuộc hạ tầng: một cổng phiên và một nguồn thành viên cho mọi API, và kiểm quyền ngay trong giao dịch ghi. Mã chưa thêm nhà cung cấp, đăng nhập, credential, biến môi trường hay route; lựa chọn hạ tầng ghi ở mục "Đã chốt".

## Kết quả rà ngày 19/12/2026

| Phần               | Trong repo (`codex/b2b-wip-local`)                                                                                                            | Đích triển khai                                                                                                           |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Phiên              | Chỉ có hợp đồng `verifySession` trong [b2b-auth](b2b-auth.md). Không có nhà cung cấp, luồng đăng nhập, cookie hay khóa ký.                    | `vercel.json` không khai báo phiên. `.env.example` chỉ có khóa AI.                                                        |
| Thành viên tổ chức | Chỉ có hợp đồng `readAccess` trả `AccessSnapshot`. Không có bảng tổ chức, thành viên hay quy trình duyệt.                                     | Không có.                                                                                                                 |
| Kho giao dịch      | [SQLite](../server/expert-sqlite.mjs) chỉ dùng trong test, cần Node 24.10. Không có cơ sở dữ liệu dùng chung, chưa phụ thuộc gói lưu trữ nào. | Hàm Vercel không có ổ đĩa bền. Repo chưa khai báo tích hợp lưu trữ. README ghi sẽ nhập repo vào Vercel khi sẵn sàng host. |

Không xem được dự án Vercel: connector cần cấp thêm quyền tài khoản và lần rà này không cấp quyền nào.

## Phần nối đã có

1. **Một điểm nối.** [`createMemberVerify({ auth, capability })`](../server/b2b-access.mjs) dựng `verify` cho tìm ứng viên, E4, quảng bá, tài trợ và xác minh từ đúng `auth` của điều phối: `origin`, `cookieName`, `verifySession`, `readAccess`. Đọc được cả `Request` của hàm Vercel lẫn `IncomingMessage` của Node, cùng luật cookie và Origin với điều phối. Thiếu hoặc sai cấu hình thì trả `null` và API giữ `503`.
2. **Cờ riêng cho từng API.** Mỗi API cần đúng một cờ đặt `true` (bảng cờ ở mục "Đã chốt"), trên tổ chức thuộc phía được phép, đã duyệt (trừ `canRequestVerification`), thành viên còn hoạt động và khớp tổ chức của phiên. Danh tính trả thêm `side` của tổ chức. `canCoordinate`, vai trò hay gói không tự cấp cờ nào. Thiếu cờ trả `403`, phiên hỏng trả `401`, nguồn lỗi trả `503`. Không cache, nên thu hồi có hiệu lực từ lần gọi sau.
3. **Kiểm quyền trong giao dịch.** Kho của E4, quảng bá, tài trợ và xác minh đọc ảnh chụp quyền trong chính giao dịch ghi; `transactionGuard` kiểm lại bằng cùng quy tắc, theo giờ của kho, kể cả `side` với cờ dùng cho hai phía. Thu hồi phiên, thành viên, cờ hay duyệt tổ chức trước commit thì rollback và trả `401` hoặc `403`. Kho không đưa ảnh chụp, hoặc `verify` không trả `sessionId`, thì trả `503`.

Ghép ở composition root khi đã có nguồn thật (hiện chưa nối vào `api/` hay `server/serve.mjs`):

```js
const auth = { origin, cookieName, verifySession, readAccess };
createTalentSearchHandlers({
  enabled: true,
  verify: createMemberVerify({ auth, capability: 'canSearchTalent' }),
  source,
});
createRecruitmentHandlers({
  enabled: true,
  verify: createMemberVerify({ auth, capability: 'canInviteCandidates' }),
  candidates,
  store,
  limit,
});
```

## Hợp đồng kho B2B

Áp cho E4, quảng bá, tài trợ và xác minh. `store.atomic(scope, update, { sessionId, subjectId })` làm trong một giao dịch: đọc bản ghi của phạm vi, lấy giờ của kho, đọc ảnh chụp quyền theo khóa phiên từ nguồn thành viên có thẩm quyền (`null` khi không có phiên), rồi gọi `update(state, now, access)`. Ảnh chụp phải giữ nhất quán đến commit, ví dụ cùng cơ sở dữ liệu với bảng thành viên và khóa dòng hoặc mức cô lập tuần tự. `update` ném lỗi thì rollback. Khóa phiên chỉ là mã tham chiếu, không phải cookie, và không được lưu vào bản ghi.

## Đã chốt ngày 19/12/2026

Chốt theo ủy quyền của chủ dự án, là mặc định cho giai đoạn thử, đổi bằng PR sửa mục này. Chưa tạo tài khoản, khóa hay cơ sở dữ liệu nào.

| Mã  | Việc                       | Đã chốt                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | Phiên và đăng nhập         | Better Auth chạy trong hàm của dự án, lưu phiên trong cơ sở dữ liệu ở D3. Đăng nhập bằng Google trước, email để sau khi có dịch vụ gửi thư. Cookie mặc định của Better Auth, HttpOnly, Secure, SameSite=Lax, tắt `cookieCache` để thu hồi có hiệu lực ngay. Phiên 7 ngày, gia hạn mỗi ngày; đăng xuất hay thu hồi là xóa dòng phiên. `sessionId` là `session.id`, `subjectId` là `user.id`, tổ chức của phiên là `session.activeOrganizationId`. Chủ dự án Vercel tạo `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, đặt riêng cho Production và Preview.                                                                                                                                                               |
| D2  | Tổ chức và thành viên      | Bảng `organization` và `member` của plugin organization, cộng bảng trạng thái B2B (phía `enterprise` hoặc `organizer`; `pending`, `approved`, `revoked`) do lát xác minh ghi. Đội Hustly duyệt tay (R1). Một tổ chức có nhiều thành viên với vai trò owner, admin, member (R3). Một người thuộc được nhiều tổ chức ở cả hai phía, mỗi phiên chọn một (G2). Cờ suy từ vai trò và chỉ có khi tổ chức `approved`, xem bảng dưới. Organizer gửi yêu cầu chuyên gia, Enterprise đề xuất người, như API hiện có (G3). Chưa thu tiền nên gói không mở hay khóa tính năng (R6, G5). Thu hồi tổ chức hay thành viên có hiệu lực từ lần gọi sau và ở giao dịch ghi đang chờ; dữ liệu cũ giữ để đội Hustly kiểm tra, tổ chức không xem được nữa (R4). |
| D3  | Kho giao dịch dùng chung   | Neon Postgres qua Vercel Marketplace, vùng Singapore. Một cơ sở dữ liệu chứa bảng của Better Auth, trạng thái tổ chức và mọi bản ghi B2B. Mỗi thao tác ghi đọc dòng phiên, thành viên và trạng thái tổ chức bằng `FOR SHARE` trong chính giao dịch; thu hồi sửa hay xóa đúng các dòng đó nên được xếp tuần tự. Áp cùng mức kiểm trong giao dịch như E4 cho quảng bá, xác minh và tài trợ. Gói Free cho Preview; lên gói trả phí trước khi nhận dữ liệu thật, cửa sổ khôi phục mục tiêu 7 ngày. Bản ghi B2B giữ 12 tháng từ lần cập nhật cuối; ứng viên yêu cầu xóa thì xóa trong 30 ngày (R2).                                                                                                                                             |
| D4  | Đích triển khai            | Dự án Vercel đang chạy bản thử, chủ repo sở hữu. Production là `main`, Preview là các nhánh khác, mỗi Preview dùng một nhánh dữ liệu Neon riêng, không bao giờ trỏ vào dữ liệu production. `origin` là URL production hiện tại cho tới khi có tên miền riêng. Hàm đặt ở vùng `sin1`, gần cơ sở dữ liệu. Gói Hobby chỉ cho giai đoạn thử chưa thu tiền; chuyển gói trả phí của Vercel trước khi bán gói B2B. API mở bằng PR sửa phần ghép nối, không bằng biến môi trường.                                                                                                                                                                                                                                                                  |
| D5  | Hạn mức và kiểm duyệt (R7) | E4: 20 lời mời mỗi tổ chức trong 24 giờ. Tìm ứng viên: 60 lượt mỗi tổ chức mỗi giờ (handler cần thêm hạn mức). Giữ bộ lọc phía máy chủ; đội Hustly xử lý báo cáo vi phạm trong 2 ngày làm việc, chưa duyệt trước từng lời mời.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| D6  | Nguồn hồ sơ ứng viên       | Bảng hồ sơ trong cùng cơ sở dữ liệu, gắn tài khoản của chính ứng viên. `openToRecruiters` mặc định tắt, chỉ ứng viên tự bật hay tắt, lưu thời điểm bật làm bằng chứng đồng ý. Doanh nghiệp chỉ thấy các trường API tìm kiếm đang trả, không có email hay số điện thoại. Hồ sơ demo không bao giờ vào dữ liệu production.                                                                                                                                                                                                                                                                                                                                                                                                                   |

Cờ theo vai trò, chỉ khi tổ chức đã duyệt:

| Cờ                       | Phía                     | Vai trò được cấp     | Dùng cho                |
| ------------------------ | ------------------------ | -------------------- | ----------------------- |
| `canSearchTalent`        | enterprise               | owner, admin, member | Tìm ứng viên (E5)       |
| `canInviteCandidates`    | enterprise               | owner, admin         | Lời mời tuyển dụng (E4) |
| `canCoordinate`          | cả hai                   | owner, admin         | Điều phối chuyên gia    |
| `canPromoteContests`     | organizer                | owner, admin         | Quảng bá cuộc thi       |
| `canManageSponsorship`   | cả hai, kèm `side`       | owner, admin         | Yêu cầu tài trợ         |
| `canRequestVerification` | cả hai, kể cả chưa duyệt | owner                | Gửi hồ sơ xác minh      |

`readAccess` suy các cờ này từ vai trò khi đọc ảnh chụp. `server/b2b-access.mjs` đã có năm cờ không phải điều phối, trường `side` và ngoại lệ cho tổ chức chưa duyệt; `canCoordinate` vẫn do `b2b-auth.mjs` xét.

**Trước khi nhận dữ liệu thật.** Luật Bảo vệ dữ liệu cá nhân có hiệu lực từ 1/1/2026; lưu dữ liệu ở Singapore là chuyển dữ liệu ra nước ngoài. Cần người có chuyên môn pháp lý xác nhận hồ sơ đánh giá tác động hoặc trường hợp được miễn. Chưa có xác nhận thì chỉ dùng tài khoản thử của nhóm. Người làm, không phải agent: tạo cơ sở dữ liệu Neon trong Vercel, tạo OAuth client Google, đặt biến môi trường, nâng gói khi bán.

## Giới hạn

- Chưa có kho thật nên chưa chứng minh tính nguyên tử trên cơ sở dữ liệu thật, nhiều instance hay khi khởi động lại. Test dùng kho trong bộ nhớ có một khóa tuần tự chung với thao tác thu hồi.
- Phiên hết hạn ngay sau commit không hủy lời mời đã ghi. Quyền được xét theo giờ kho lúc kiểm.
- Tìm ứng viên chỉ đọc nên không có giao dịch. Quyền được xét lại ở mỗi lần gọi.
- Điều phối chuyên gia giữ hợp đồng kho riêng (`createInTransaction`, `updateInTransaction`) nhưng dùng cùng `auth`.
- Header Cookie bị proxy gộp bằng dấu phẩy sẽ bị từ chối (`401`). Cần kiểm trên trình duyệt và hạ tầng thật.

## Kiểm thử

`node --test --test-concurrency=1 scripts/b2b-access.test.mjs scripts/recruitment.test.mjs scripts/promotions.test.mjs scripts/sponsorship.test.mjs scripts/org-verification.test.mjs scripts/b2b-auth.test.mjs scripts/talent-search.test.mjs` chạy trên Node thuần, không cần cài gói. Mọi tổ chức, thành viên, phiên và hồ sơ trong test đều là dữ liệu giả.
