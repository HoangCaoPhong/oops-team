# B2B · Phạm vi và điều kiện mở điều phối

## Dùng được trong bản build

Vào `/b2b` từ menu hoặc chân trang. Chọn 3, 6 hoặc 12 tháng để so sánh ngân sách theo giá dự kiến trong To-do và kế hoạch B2B. Tổng trả trước chỉ hiển thị khi khoảng thời gian gồm các kỳ trọn vẹn, giả định giá mỗi kỳ giữ nguyên. Chưa có bán gói, cấp tích xanh, quảng cáo, tuyển dụng, thu tiền hay thay đổi O-Rank.

**Điều phối chuyên gia đang đóng.** Nút kiểm tra quyền gọi `POST /api/expert-requests` cùng nguồn. Node mặc định, Vite và hàm Vercel trả `503` và `Cache-Control: no-store`. Không có biến môi trường để mở quyền, không đọc hồ sơ demo làm danh tính. Bản sao tĩnh dùng memory router không gọi API này.

## Phần đã triển khai sau cổng quyền

Ban tổ chức chọn đối tác đã duyệt, cuộc thi, vai trò, kỹ năng và hạn. Doanh nghiệp đề xuất chuyên gia và giờ. Ban tổ chức có thể đổi giờ. Đổi chuyên gia hoặc giờ sẽ hủy cả hai xác nhận cũ. Chỉ chốt khi hai người được chỉ định xác nhận riêng trên cùng đề xuất. Mỗi bên có thể từ chối trước khi chốt. Giờ phải ở tương lai, đến hết ngày hạn theo giờ Hà Nội. Chốt lịch chỉ ghi trạng thái, không gửi tin hay thêm vào lịch ngoài.

## Phiên, người đang hiển thị và ghi dữ liệu

1. Node nhận `createServer({ auth, store })`. Handler dựng bộ xác minh từ [hợp đồng phiên và quyền](b2b-auth.md). Truyền thẳng `verifyOrganization`, kho cũ chỉ có `create/update` hoặc SQLite đơn lẻ đều không mở được API. Không có cấu hình mặc định cho phiên hoặc kho.
2. Mỗi lần ghi, client gửi `expectedSubject` cùng `expectedOrganizer` khi tạo, hoặc `expectedOrganization` khi đề xuất, xác nhận và từ chối. Các giá trị lấy từ danh sách đang hiển thị, chỉ để đối chiếu. Máy chủ xác định danh tính từ phiên và từ chối nếu lệch hoặc thiếu. Hai người đều được đọc cùng đề xuất vẫn không thể xác nhận thay nhau bằng cách đổi phiên trong tab cũ.
3. Khi tải lại, nếu doanh nghiệp đang chọn không còn trong danh sách, biểu mẫu bỏ chọn và yêu cầu chọn lại. Khi đổi tổ chức hoặc người dùng, nội dung biểu mẫu cũ được xóa. Dữ liệu trong trang được gỡ khi hết hạn hoặc có lỗi quyền. Thu hồi sớm được nhận biết ở lần gọi kế tiếp.
4. Chỉ người tạo và người được chỉ định ở phía đối tác có quyền đọc hay sửa khi cả hai phân công vẫn hợp lệ. Chưa có chuyển giao. Kho lọc theo tổ chức và người. Handler đối chiếu thêm quan hệ, hai người phụ trách và phiên bản bản ghi. Xung đột trả `409`.
5. Khi mất phản hồi tạo, trình duyệt tự thử lại tối đa một lần với cùng nội dung và `submissionId` trong phiên hiển thị còn hạn. Tạo mới sau khi tải lại dùng mã khác. **Nếu vừa gửi thay đổi rồi gặp 401 hoặc mất phản hồi, đăng nhập lại nếu cần và kiểm tra danh sách trước khi thử tiếp.** Giao dịch có thể đã commit trước khi máy chủ kiểm hạn lần cuối.

## Kiểm tra cục bộ

Dùng Node 24 có `DatabaseSync.setAuthorizer` (từ 24.10). Chạy `npm run check`, `node --test --test-concurrency=1 scripts/*.test.mjs` và `npm run test:ui`. Để kiểm riêng sau build, chạy `node --test scripts/b2b-auth.test.mjs scripts/expert-requests.test.mjs` và `node scripts/ui-expert-requests.mjs`.

[scripts/expert-fixture.mjs](../scripts/expert-fixture.mjs) chỉ cấp dữ liệu giả cho test. Playwright dùng hai ngữ cảnh trình duyệt, chặn nguồn ngoài và ánh xạ đúng origin HTTP loopback sang origin HTTPS giả trong test. API test dùng hai luồng Node và tệp SQLite tạm, kiểm ghi đồng thời, thử lại, lỗi sau UPDATE và khóa cản COMMIT. Kiểm lại dữ liệu lưu sau mỗi ca hết hạn ở ranh giới commit. **Quyền thử nằm trong bộ nhớ, ngoài giao dịch SQLite.** Chưa chứng minh thu hồi nguyên tử hoặc độ bền đa máy.

## Trước khi mở trên website

1. Duyệt nội dung, cách so sánh giá và chính sách giới hạn một người điều phối mỗi bên. Chốt đích GitHub và môi trường website theo quy trình trong [CONTRIBUTING](../CONTRIBUTING.md).
2. Nối phiên máy chủ, chống giả mạo yêu cầu, kiểm thành viên và đối tác hai chiều. Kiểm hết hạn, thu hồi và đổi người phụ trách trên môi trường thử có cách ly.
3. Cung cấp kho dữ liệu bền vững dùng chung có giao dịch, kiểm quyền cùng thao tác ghi đến khi commit, ràng buộc duy nhất, kiểm phiên bản, sao lưu và phục hồi. `server/expert-sqlite.mjs` chỉ được nối trong test. Không dựa vào tệp local của Vercel. Danh sách hiện xét tối đa 100 bản mới nhất của người dùng trước khi lọc đối tác, cần phân trang khi mở rộng.
4. Chỉ thay hàm Vercel đang đóng khi có đủ hai phụ thuộc. Kiểm lại trên nhiều instance, kể cả khi khởi động lại, mất kết nối và lỗi commit. Duyệt chính sách lưu dữ liệu, kiểm toán và giới hạn lưu lượng trước khi tiếp nhận dữ liệu thật.
