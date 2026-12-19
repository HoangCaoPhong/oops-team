# Demo tìm kiếm và hồ sơ · 17/12/2026

**Mở nhanh** bằng `npm run dev:ai` sau khi cài gói theo [README](../README.md). Khi đã đặt `GEMINI_API_KEY` trong cấu hình máy chủ, thử tìm “khởi nghiệp” rồi chọn “Sau đại học”. Chạy `AI_PROVIDER=rules npm run dev` để xem chế độ gợi ý theo quy tắc.

## Đối chiếu với phân công

| Hạng mục                 | Có thể kiểm tra ở đâu                                                                                                                                        | Giới hạn                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| Tìm kiếm và tổng quan AI | `/` tìm tiếng Việt có dấu, không dấu hoặc tiếng Anh. Lọc theo trạng thái, loại, đối tượng, đơn vị tổ chức và lĩnh vực. Mở nguồn rồi quay lại vẫn giữ bộ lọc. | 11 bản ghi công khai, dữ liệu ngày 17/12. Không đồng bộ trực tiếp với Hustly.       |
| Tìm người và kết nối     | `/leaderboard` tìm “acsl”, tên, trường hoặc kỹ năng. Vào hồ sơ, theo dõi hoặc kết bạn rồi xem `/your-activities`.                                            | 7 nhân vật hư cấu và 1 tài khoản trên trình duyệt. Không gửi lời mời thật.          |
| Hồ sơ và thành tích      | `/me?tab=achievements` thêm kết quả, dùng tệp mẫu rồi bấm “Duyệt thử”. Kiểm tra số điểm và hạng.                                                             | Chỉ lưu tên tệp. Điểm O-Rank và thao tác duyệt là mô phỏng.                         |
| Liên hệ                  | `/me?tab=contact` sửa hồ sơ, bật quyền xem rồi thử góc nhìn nhà tuyển dụng ở `/u/me?tab=contact`.                                                            | Tài khoản mới ẩn liên hệ. Không gửi email, không có đăng nhập hoặc phân quyền thật. |

## Minh hoạ trong 90 giây

1. **30 giây** · Tìm “khởi nghiệp”. Từ bốn kết quả, chọn “Sau đại học” để còn MIT. Xem điều kiện tham gia và link thể lệ. MIT đã đóng đăng ký. Bỏ bộ lọc và thử “Học sinh muốn làm điện mặt trời” trong bản có AI.
2. **25 giây** · Vào MIT, xem hồ sơ mẫu có thành tích ở cuộc thi đó, thử theo dõi rồi mở Hoạt động. Đây là ví dụ minh hoạ thiết kế, không chứng minh người thật đã đạt giải.
3. **35 giây** · Vào Thành tích của tôi, thêm kết quả mẫu. Khi chưa duyệt, điểm không đổi. Duyệt thử, kiểm tra cách tính. Bật và tắt liên hệ để cho thấy thông tin nào xuất hiện.

## Giới hạn cần biết khi ghép

- AI chọn gợi ý và tiêu chí so sánh trong tối đa 8 bản ghi. Ứng dụng đọc tên, điều kiện, thời hạn và liên kết từ dữ liệu. Khi câu có từ 4 từ và không khớp hết, mô hình có thể đề xuất một cuộc thi liên quan. Bộ lọc và các điều kiện nhận diện được vẫn áp dụng. Chỉ hiện gợi ý có căn cứ từ nhóm chủ đề. Có thể bỏ sót ý định hoặc hiểu sai, cần xem thể lệ gốc.
- Ở chế độ thường, mất kết nối, quá tải hoặc mô hình trả sai định dạng, phần tóm tắt được gắn nhãn dùng quy tắc. Không tự chuyển sang dịch vụ trả phí. Tệp HTML dùng quy tắc và hình minh hoạ cục bộ.
- Điểm O-Rank ở `src/lib/orank.ts`. `contestRank` lấy hạng đã thẩm định theo bộ tiêu chí, nếu chưa có thì dùng quy tắc tạm. Hạng A/B/C lần lượt 100/60/30 điểm nhân hệ số giải. Mỗi cuộc thi mỗi năm chỉ cộng kết quả đã duyệt cao nhất. Điểm bằng nhau cùng hạng. Khi có tiêu chí chính thức cần cập nhật cả phần giải thích và ví dụ.
