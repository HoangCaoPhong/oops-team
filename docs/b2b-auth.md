# B2B · Xác minh phiên và quyền điều phối

**Chưa mở điều phối.** Nhánh này chỉ bổ sung [bộ xác minh cho Node](../server/b2b-auth.mjs) và [kiểu dữ liệu tích hợp](../server/b2b-auth.d.mts). Chưa có nhà cung cấp danh tính, kho quyền hay kho yêu cầu chuyên gia dùng chung. Không có tài khoản mẫu, cờ môi trường, luồng cấp phiên hay API mới.

## Điểm ghép với `8292f04`

Ứng viên chuyên gia có `createServer({ verifyOrganization, store })`. Khi tích hợp, mã khởi tạo phía máy chủ tạo `verifyOrganization` bằng `createOrganizationVerifier({ origin, cookieName, verifySession, readAccess })`. `store` của chuyên gia là phụ thuộc riêng với `list/read/create/update`. Không dùng kho hồ sơ trình duyệt, gateway AI hoặc SQLite kiểm thử để cấp quyền. Trên nền `6d0712b` chưa có route chuyên gia.

1. **Xác định nguồn.** Truyền origin HTTPS chính xác (không có đường dẫn hoặc dấu / cuối) và tên cookie do máy chủ cấu hình. Bộ đọc dành cho POST cùng nguồn của ứng viên. Thiếu hoặc sai Origin, Sec-Fetch-Site khác same-origin nếu có, cookie rỗng, trùng tên hay sai cú pháp đều bị từ chối. Không suy ra origin từ Host hay forwarded headers. Handler chuyên gia vẫn phải giữ kiểm tra phương thức, JSON, kích thước và no-store.
2. **Xác minh phiên.** `verifySession(cookieValue)` chỉ nhận giá trị cookie nguyên dạng. Adapter phải xác minh với nguồn phiên tin cậy mỗi lần gọi, kể cả trạng thái thu hồi, và ánh xạ sang ID nội bộ ổn định. `sessionId` là mã tham chiếu không dùng làm bằng chứng đăng nhập. Không chuyển cookie cho kho quyền. Phiên vô hiệu trả `null`, lỗi hạ tầng phải throw. Không ghi log cookie hoặc dữ liệu xác thực.
3. **Đọc quyền.** `readAccess({ sessionId, subjectId })` lấy một ảnh chụp nhất quán, mới nhất theo cả hai khóa. Phiên không tồn tại trả `null`. Ràng buộc phiên phía máy chủ chọn đúng một tổ chức. Không có ràng buộc rõ ràng thì từ chối. Tổ chức phải được duyệt, thành viên còn hoạt động, có `canCoordinate === true` và khớp cả người lẫn tổ chức. Vai trò hay tổ chức gửi từ client không tham gia quyết định.
4. **Đối chiếu hai phía.** Trả các cặp phân công hiện tại, không kèm lịch sử. Mỗi chiều nêu tổ chức nguồn, đích và người điều phối của nguồn. Phải có cả hai chiều đang hoạt động, hai bên khác loại, khác tổ chức và khác người. Thành viên đối tác cũng phải đủ quyền. Cặp trùng hoặc mơ hồ bị loại. Kho phải báo đủ các phân công đang tranh chấp, không chọn dòng đầu tiên. Khi người phụ trách thay đổi, handler vẫn đối chiếu cả hai ID trong bản ghi cũ.
5. **Hạn và thu hồi.** Các hạn dùng mili giây Unix nguyên an toàn. Lấy hạn sớm hơn giữa hai nguồn, kiểm lại sau khi đọc kho. Adapter phải phản ánh mọi hạn, khóa hoặc thu hồi tương ứng trong trạng thái hiệu lực. Không cache kết quả. Cùng cookie sẽ mất quyền ở lần gọi tiếp theo khi nguồn đã ghi nhận thu hồi.

| Kết quả                                                                                           | Cách handler `8292f04` xử lý                                           |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Factory trả `null` khi thiếu cấu hình hoặc phụ thuộc, adapter ném lỗi, hay thiếu store chuyên gia | 503, không trả chi tiết nội bộ                                         |
| Bộ xác minh trả `null` khi yêu cầu hoặc phiên không hợp lệ                                        | 401 nếu đến bước xác minh. Handler chặn sớm Sec-Fetch-Site sai với 403 |
| Có phiên nhưng không có quyền tổ chức                                                             | 403, không trả danh sách đối tác                                       |
| Có quyền, không có đối tác hợp lệ                                                                 | `partners: []`, không xem hoặc sửa được bản ghi của đối tác đó         |

## Điều kiện còn thiếu trước khi mở

- Chốt nhà cung cấp, ánh xạ ID, nguồn HTTPS, cách cấp, xoay và thu hồi phiên. Nếu dùng cookie như điểm ghép này, cần cấu hình Secure, HttpOnly, SameSite phù hợp và kiểm tra trên trình duyệt thật. Chưa có giá trị mặc định cho host, tên cookie hay thời lượng.
- Chốt nguồn duyệt tổ chức, cấp và thu hồi thành viên, cách chọn tổ chức khi có nhiều tư cách, số người điều phối và chuyển giao hồ sơ cũ. Bộ xác minh chỉ tiêu thụ quyết định đã có.
- Cần kho dùng chung có giao dịch và ràng buộc duy nhất. Đặc biệt, `8292f04:server/expert-requests.mjs` chỉ kiểm lại hạn của danh tính đã đọc khi ghi. **Thu hồi sau bước xác minh nhưng trước commit vẫn có thể lọt qua.** Khi ghép thật phải truyền ngữ cảnh phiên nội bộ đến giao dịch, kiểm tra lại phiên, quyền, quan hệ và người phụ trách trên bản mới nhất cùng với phiên bản bản ghi. Kiểm thử cạnh tranh, lỗi commit, khởi động lại và nhiều instance trước khi mở. Giữ nguyên các điều kiện về sao lưu, lưu giữ, kiểm toán và giới hạn lưu lượng trong `8292f04:docs/b2b.md`.

## Kiểm thử độc lập

Chạy `node --test scripts/b2b-auth.test.mjs` bằng Node 24. Các adapter giả chỉ tồn tại trong kiểm thử. Kết quả này không chứng minh xác thực với nhà cung cấp thật hay tính nguyên tử của kho dùng chung.
