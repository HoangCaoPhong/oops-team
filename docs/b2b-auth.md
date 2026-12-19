# B2B · Xác minh phiên và quyền điều phối

**Điều phối vẫn đóng.** Bản tích hợp local ghép handler của `8292f04` với [bộ xác minh](../server/b2b-auth.mjs) từ `79de202`. Chưa có nhà cung cấp phiên, nguồn quyền và kho giao dịch chung. Không tạo tài khoản, luồng cấp phiên, cờ môi trường hoặc API mới.

## Điểm ghép Node

`createServer({ auth, store })` dùng [kiểu xác minh](../server/b2b-auth.d.mts) và [kiểu giao dịch](../server/expert-requests.d.mts). Handler tạo bộ xác minh từ `auth` gồm `origin`, `cookieName`, `verifySession` và `readAccess`. Thiếu một trong các phụ thuộc hoặc dùng giao diện cũ chỉ có `verifyOrganization` thì POST trả `503`, kể cả khi đọc danh sách. Không dùng hồ sơ trình duyệt, gateway AI hoặc SQLite thử để cấp quyền.

1. **Xác định nguồn.** Truyền origin HTTPS chính xác (không có đường dẫn hoặc dấu / cuối) và tên cookie do máy chủ cấu hình. Bộ đọc dành cho POST cùng nguồn của ứng viên. Thiếu hoặc sai Origin, Sec-Fetch-Site khác same-origin nếu có, cookie rỗng, trùng tên hay sai cú pháp đều bị từ chối. Không suy ra origin từ Host hay forwarded headers. Handler chuyên gia vẫn phải giữ kiểm tra phương thức, JSON, kích thước và no-store.
2. **Xác minh phiên.** `verifySession(cookieValue)` chỉ nhận giá trị cookie nguyên dạng. Adapter phải xác minh với nguồn phiên tin cậy mỗi lần gọi, kể cả trạng thái thu hồi, và ánh xạ sang ID nội bộ ổn định. `sessionId` là mã tham chiếu không dùng làm bằng chứng đăng nhập. Không chuyển cookie cho kho quyền. Phiên vô hiệu trả `null`, lỗi hạ tầng phải throw. Không ghi log cookie hoặc dữ liệu xác thực.
3. **Đọc quyền.** `readAccess({ sessionId, subjectId })` lấy một ảnh chụp nhất quán, mới nhất theo cả hai khóa. Phiên không tồn tại trả `null`. Ràng buộc phiên phía máy chủ chọn đúng một tổ chức. Không có ràng buộc rõ ràng thì từ chối. Tổ chức phải được duyệt, thành viên còn hoạt động, có `canCoordinate === true` và khớp cả người lẫn tổ chức. Vai trò hay tổ chức gửi từ client không tham gia quyết định.
4. **Đối chiếu hai phía.** Trả các cặp phân công hiện tại, không kèm lịch sử. Mỗi chiều nêu tổ chức nguồn, đích và người điều phối của nguồn. Phải có cả hai chiều đang hoạt động, hai bên khác loại, khác tổ chức và khác người. Thành viên đối tác cũng phải đủ quyền. Cặp trùng hoặc mơ hồ bị loại. Kho phải báo đủ các phân công đang tranh chấp, không chọn dòng đầu tiên. Khi người phụ trách thay đổi, handler vẫn đối chiếu cả hai ID trong bản ghi cũ.
5. **Hạn và thu hồi.** Các hạn dùng mili giây Unix nguyên an toàn. Lấy hạn sớm hơn giữa hai nguồn, kiểm lại sau khi đọc kho. Adapter phải phản ánh mọi hạn, khóa hoặc thu hồi tương ứng trong trạng thái hiệu lực. Không cache kết quả. Cùng cookie sẽ mất quyền ở lần gọi tiếp theo khi nguồn đã ghi nhận thu hồi.

| Kết quả                                                                                           | Phản hồi của handler                                                   |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Factory trả `null` khi thiếu cấu hình hoặc phụ thuộc, adapter ném lỗi, hay thiếu store chuyên gia | 503, không trả chi tiết nội bộ                                         |
| Bộ xác minh trả `null` khi yêu cầu hoặc phiên không hợp lệ                                        | 401 nếu đến bước xác minh. Handler chặn sớm Sec-Fetch-Site sai với 403 |
| Có phiên nhưng không có quyền tổ chức                                                             | 403, không trả danh sách đối tác                                       |
| Có quyền, không có đối tác hợp lệ                                                                 | `partners: []`, không xem hoặc sửa được bản ghi của đối tác đó         |

## Ràng buộc giao dịch

- Kho có `list`, `read`, `createInTransaction` và `updateInTransaction`. Hai hàm ghi nhận khóa nội bộ `{ sessionId, subjectId }` tách khỏi dữ liệu yêu cầu. Không lưu cookie hoặc mã phiên vào yêu cầu, không đưa chúng vào phản hồi. Các trường `expected*` chỉ để [chặn thao tác từ giao diện cũ](b2b.md).
- Trong giao dịch, kho lấy ảnh chụp quyền hiện tại từ nguồn có thẩm quyền theo cả hai khóa. Khi tạo, gọi `authorize(access)` trước ghi hoặc trả lại kết quả đã lưu theo cặp tổ chức và mã gửi. Khi sửa, gọi `transition(record, access)` trên bản mới nhất để kiểm quyền và phiên bản. Trước commit, gọi `beforeCommit(access)` với trạng thái hiệu lực. Mọi callback đều đồng bộ. Lỗi phải hủy giao dịch. Chỉ trả thành công sau khi commit. Handler từ chối kết quả ghi thiếu bước kiểm tra, nhưng không thể hủy thay một kho đã ghi sai hợp đồng.
- Các lần kiểm phải giữ nguyên phiên, người, tổ chức, phía và hai người phụ trách. Hạn chỉ được rút ngắn. Kho phải bảo đảm không có thu hồi lọt giữa lần kiểm cuối và commit. **Chưa có kho thực hiện được cam kết này.** Đọc quyền lần nữa từ một nguồn độc lập không đủ.
- Trong kiểm thử, SQLite kiểm khi chuẩn bị câu lệnh `COMMIT`. Nếu phiên đã hết hạn lúc đó, đóng giao dịch sẽ rollback. Nếu hết hạn sau khi commit thành công, handler vẫn chặn phản hồi bằng `401`. Cả hai ca đều đọc lại tệp SQLite. Khoảng chờ sau khi chuẩn bị lệnh và trước khi commit thực sự hoàn tất vẫn là giới hạn của mô hình thử.

## Điều kiện còn thiếu trước khi mở

- Chốt nhà cung cấp, ánh xạ ID, nguồn HTTPS, cách cấp, xoay và thu hồi phiên. Nếu dùng cookie như điểm ghép này, cần cấu hình Secure, HttpOnly, SameSite phù hợp và kiểm tra trên trình duyệt thật. Chưa có giá trị mặc định cho host, tên cookie hay thời lượng.
- Chốt nguồn duyệt tổ chức, cấp và thu hồi thành viên, cách chọn tổ chức khi có nhiều tư cách, số người điều phối và chuyển giao hồ sơ cũ. Bộ xác minh chỉ tiêu thụ quyết định đã có.
- **Blocker thu hồi trước commit.** Cần kho dùng chung với ràng buộc duy nhất và cơ chế bảo đảm việc thu hồi phiên, thành viên, phân công hoặc đối tác được xét nguyên tử cùng thao tác ghi. Kiểm cạnh tranh bằng giao dịch độc lập trên nguồn quyền và dữ liệu thật trong môi trường cách ly, kể cả lỗi commit, khởi động lại và nhiều instance. Giữ các điều kiện sao lưu, lưu giữ, kiểm toán và giới hạn lưu lượng trong [phạm vi B2B](b2b.md).
