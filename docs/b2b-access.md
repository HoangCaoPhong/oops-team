# B2B · Phiên, thành viên và kho giao dịch dùng chung

**Vẫn đóng.** Tìm ứng viên, lời mời E4 và điều phối chuyên gia đều trả `503` mặc định. Bản này chỉ thêm phần nối không phụ thuộc hạ tầng: một cổng phiên và một nguồn thành viên cho cả ba API, và kiểm quyền E4 ngay trong giao dịch ghi. Không chọn nhà cung cấp, không làm đăng nhập, không thêm credential, biến môi trường hay route.

## Kết quả rà ngày 19/12/2026

| Phần               | Trong repo (`codex/b2b-wip-local`)                                                                                                            | Đích triển khai                                                                                                           |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Phiên              | Chỉ có hợp đồng `verifySession` trong [b2b-auth](b2b-auth.md). Không có nhà cung cấp, luồng đăng nhập, cookie hay khóa ký.                    | `vercel.json` không khai báo phiên. `.env.example` chỉ có khóa AI.                                                        |
| Thành viên tổ chức | Chỉ có hợp đồng `readAccess` trả `AccessSnapshot`. Không có bảng tổ chức, thành viên hay quy trình duyệt.                                     | Không có.                                                                                                                 |
| Kho giao dịch      | [SQLite](../server/expert-sqlite.mjs) chỉ dùng trong test, cần Node 24.10. Không có cơ sở dữ liệu dùng chung, chưa phụ thuộc gói lưu trữ nào. | Hàm Vercel không có ổ đĩa bền. Repo chưa khai báo tích hợp lưu trữ. README ghi sẽ nhập repo vào Vercel khi sẵn sàng host. |

Không xem được dự án Vercel: connector cần cấp thêm quyền tài khoản và lần rà này không cấp quyền nào.

## Phần nối đã có

1. **Một điểm nối.** [`createMemberVerify({ auth, capability })`](../server/b2b-access.mjs) dựng `verify` cho tìm ứng viên và E4 từ đúng `auth` của điều phối: `origin`, `cookieName`, `verifySession`, `readAccess`. Đọc được cả `Request` của hàm Vercel lẫn `IncomingMessage` của Node, cùng luật cookie và Origin với điều phối. Thiếu hoặc sai cấu hình thì trả `null` và API giữ `503`.
2. **Cờ riêng cho từng API.** Thành viên cần `canSearchTalent` để tìm và `canInviteCandidates` để mời, đặt đúng `true` trên một tổ chức `enterprise` đã duyệt, còn hoạt động và khớp tổ chức của phiên. `canCoordinate`, vai trò hay gói không tự cấp hai cờ này. Thiếu cờ trả `403`, phiên hỏng trả `401`, nguồn lỗi trả `503`. Không cache, nên thu hồi có hiệu lực từ lần gọi sau.
3. **Kiểm quyền E4 trong giao dịch.** Kho đọc ảnh chụp quyền trong chính giao dịch ghi. E4 kiểm lại bằng cùng quy tắc, theo giờ của kho. Thu hồi phiên, thành viên, cờ hay duyệt tổ chức trước commit thì rollback và trả `401` hoặc `403`. Kho không đưa ảnh chụp, hoặc `verify` không trả `sessionId`, thì trả `503`.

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

## Hợp đồng kho E4

`store.atomic(organization, update, { sessionId, subjectId })` làm trong một giao dịch: đọc bản ghi của tổ chức, lấy giờ của kho, đọc ảnh chụp quyền theo khóa phiên từ nguồn thành viên có thẩm quyền (`null` khi không có phiên), rồi gọi `update(state, now, access)`. Ảnh chụp phải giữ nhất quán đến commit, ví dụ cùng cơ sở dữ liệu với bảng thành viên và khóa dòng hoặc mức cô lập tuần tự. `update` ném lỗi thì rollback. Khóa phiên chỉ là mã tham chiếu, không phải cookie, và không được lưu vào lời mời.

## Cần chủ dự án quyết định hoặc cấp

| Mã  | Việc                       | Cần chốt                                                                                                                                                                                                                                                       |
| --- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Phiên và đăng nhập         | Nhà cung cấp, ánh xạ sang ID nội bộ ổn định, origin HTTPS chính xác, tên cookie, thời hạn, xoay và thu hồi phiên, cờ Secure, HttpOnly, SameSite. Ai tạo khóa bí mật và lưu ở biến môi trường nào. Không đưa khóa vào repo.                                     |
| D2  | Tổ chức và thành viên      | Nơi lưu. Ai duyệt tổ chức (R1, nối với lát xác minh). Một tổ chức có nhiều thành viên không (R3). Ai được `canSearchTalent`, `canInviteCandidates`, `canCoordinate`, có phụ thuộc gói hay thanh toán không (G3, R6, G5). Thu hồi xử lý dữ liệu cũ ra sao (R4). |
| D3  | Kho giao dịch dùng chung   | Một cơ sở dữ liệu có giao dịch, dùng chung cho mọi instance, chứa cả bảng thành viên và bản ghi B2B để thu hồi được xếp tuần tự với thao tác ghi. Sao lưu, phục hồi, thời gian giữ và xóa dữ liệu ứng viên (R2), nơi đặt dữ liệu.                              |
| D4  | Đích triển khai            | Dự án Vercel nào, ai sở hữu, tên miền production cho `origin`, tách dữ liệu preview và production, ai đặt biến môi trường.                                                                                                                                     |
| D5  | Hạn mức và kiểm duyệt (R7) | Con số `limit` cho E4 (bắt buộc, không có mặc định), hạn mức cho tìm kiếm, ai kiểm duyệt nội dung lời mời.                                                                                                                                                     |
| D6  | Nguồn hồ sơ ứng viên       | Hồ sơ thật có công tắc đồng ý do ứng viên bật, dùng chung cho tìm kiếm và E4. Ngoài phạm vi bản này nhưng vẫn chặn việc mở.                                                                                                                                    |

Hai cách giữ thu hồi nguyên tử: nguồn thành viên và kho B2B nằm chung một cơ sở dữ liệu, hoặc nguồn thành viên cung cấp khóa dùng chung với kho. Đọc quyền lần nữa từ một dịch vụ độc lập ngay trước commit vẫn để lọt khoảng hở.

## Giới hạn

- Chưa có kho thật nên chưa chứng minh tính nguyên tử trên cơ sở dữ liệu thật, nhiều instance hay khi khởi động lại. Test dùng kho trong bộ nhớ có một khóa tuần tự chung với thao tác thu hồi.
- Phiên hết hạn ngay sau commit không hủy lời mời đã ghi. Quyền được xét theo giờ kho lúc kiểm.
- Tìm ứng viên chỉ đọc nên không có giao dịch. Quyền được xét lại ở mỗi lần gọi.
- Điều phối chuyên gia giữ hợp đồng kho riêng (`createInTransaction`, `updateInTransaction`) nhưng dùng cùng `auth`.
- Header Cookie bị proxy gộp bằng dấu phẩy sẽ bị từ chối (`401`). Cần kiểm trên trình duyệt và hạ tầng thật.

## Kiểm thử

`node --test --test-concurrency=1 scripts/b2b-access.test.mjs scripts/recruitment.test.mjs scripts/b2b-auth.test.mjs scripts/talent-search.test.mjs` chạy trên Node thuần, không cần cài gói. Mọi tổ chức, thành viên, phiên và hồ sơ trong test đều là dữ liệu giả.
