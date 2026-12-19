# B2B · Phạm vi và điều kiện mở điều phối

## Dùng được trong bản build

Vào `/b2b` từ menu hoặc chân trang. Chọn 3, 6 hoặc 12 tháng để so sánh ngân sách theo giá dự kiến trong To-do và kế hoạch B2B. Tổng trả trước chỉ hiển thị khi khoảng thời gian gồm các kỳ trọn vẹn, giả định giá mỗi kỳ giữ nguyên. Chưa có bán gói, cấp tích xanh, quảng cáo, tuyển dụng, thu tiền hay thay đổi O-Rank.

**Điều phối chuyên gia đang đóng.** Nút kiểm tra quyền gọi `POST /api/expert-requests` cùng nguồn. Node mặc định, Vite và hàm Vercel trả `503` và `Cache-Control: no-store`. Không có biến môi trường để mở quyền, không đọc hồ sơ demo làm danh tính. Bản sao tĩnh dùng memory router không gọi API này.

## Phần đã triển khai sau cổng quyền

Ban tổ chức chọn đối tác đã duyệt, cuộc thi, vai trò, kỹ năng và hạn. Doanh nghiệp đề xuất chuyên gia và giờ. Ban tổ chức có thể đổi giờ. Đổi chuyên gia hoặc giờ sẽ hủy cả hai xác nhận cũ. Chỉ chốt khi hai người được chỉ định xác nhận riêng trên cùng đề xuất. Mỗi bên có thể từ chối trước khi chốt. Giờ phải ở tương lai, đến hết ngày hạn theo giờ Hà Nội. Chốt lịch chỉ ghi trạng thái, không gửi tin hay thêm vào lịch ngoài.

| Thành phần                | Hợp đồng                                                                                                                                                                                                                                                                                                                          |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `server/serve.mjs`        | `createServer({ verifyOrganization, store })` chỉ nhận phụ thuộc do máy chủ cung cấp. Chưa nối nhà cung cấp danh tính thật.                                                                                                                                                                                                       |
| `verifyOrganization(req)` | Xác minh phiên, hạn `expiresAt` theo mili giây Unix, thành viên, tổ chức đã duyệt và quyền `canCoordinate` mỗi lần gọi. Trả `authenticated`, `verified`, `id` tổ chức, `subjectId` người dùng, `side` và `partners` đang được phép. Mỗi đối tác có `id`, `name` và `coordinatorId` lấy từ máy chủ. Dùng định danh nội bộ ổn định. |
| Phạm vi truy cập          | Mỗi yêu cầu gắn với hai tổ chức và hai người khác nhau. Chỉ người tạo và người đối tác được chỉ định đọc hoặc sửa khi quan hệ vẫn hợp lệ. `expectedOrganizer` và `expectedSubject` chỉ chống gửi nhầm khi đổi phiên. Chưa có chuyển giao người phụ trách.                                                                         |
| `store`                   | `list` và `read` lọc theo tổ chức và người. `create` kiểm phiên trong giao dịch và chống trùng theo tổ chức cùng `submissionId`. `update` phải đọc bản mới nhất, kiểm quyền, hạn và phiên bản rồi ghi trong cùng giao dịch. Chỉ trả thành công sau khi commit.                                                                    |
| Trình duyệt               | Thử lại một lần với cùng mã yêu cầu nếu mất kết nối khi tạo. Tạo mới sau khi tải lại trang dùng mã khác, cần đối soát danh sách trước. Xung đột trả `409`. Dữ liệu điều phối nằm trong bộ nhớ trang, được gỡ khi hết thời hạn hoặc nhận lỗi quyền. Thu hồi sớm được nhận biết ở lần gọi kế tiếp.                                  |

## Kiểm tra cục bộ

Dùng Node 24 và các công cụ sẵn có của dự án. Chạy `npm run check`, `node --test --test-concurrency=1 scripts/*.test.mjs` và `npm run test:ui`. Để kiểm riêng sau build, chạy `node --test scripts/expert-requests.test.mjs` và `node scripts/ui-expert-requests.mjs`.

Danh tính thử và dữ liệu mẫu chỉ được cấp trong hai tập kiểm thử này. Kiểm giao dịch qua hai máy chủ trên hai luồng cùng máy, cùng tệp SQLite tạm, có thử lỗi sau UPDATE, ghi cạnh tranh, mất phản hồi sau commit và thu hồi quyền. Playwright dùng hai phiên riêng, chặn nguồn ngoài và kiểm hiển thị sau khi phiên hết hạn. Các kiểm tra này chưa chứng minh độ bền đa máy hoặc xác thực thật.

## Trước khi mở trên website

1. Duyệt nội dung, cách so sánh giá và chính sách giới hạn một người điều phối mỗi bên. Chốt đích GitHub và môi trường website theo quy trình trong [CONTRIBUTING](../CONTRIBUTING.md).
2. Nối phiên máy chủ, chống giả mạo yêu cầu, kiểm thành viên và đối tác hai chiều. Kiểm hết hạn, thu hồi và đổi người phụ trách trên môi trường thử có cách ly.
3. Cung cấp kho dữ liệu bền vững dùng chung có giao dịch, ràng buộc duy nhất, kiểm phiên bản, sao lưu và phục hồi. `server/expert-sqlite.mjs` chỉ được nối trong test. Không dựa vào tệp local của Vercel. Danh sách hiện xét tối đa 100 bản mới nhất của người dùng trước khi lọc đối tác, cần phân trang khi mở rộng.
4. Chỉ thay hàm Vercel đang đóng khi có đủ hai phụ thuộc. Kiểm lại trên nhiều instance, kể cả khi khởi động lại, mất kết nối và lỗi commit. Duyệt chính sách lưu dữ liệu, kiểm toán và giới hạn lưu lượng trước khi tiếp nhận dữ liệu thật.
