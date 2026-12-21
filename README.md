# Finance-Management-2

Ứng dụng React, TypeScript, Tailwind CSS và Express dùng Node.js 24+. Mọi lệnh chạy từ thư mục gốc.

## Kết nối trực tiếp với Neon

Chạy `npm ci` khi cài mới. Đặt URL PostgreSQL pooled vào DATABASE_URL trong `.env.local` ở thư mục gốc. Chạy `npm run db:check` để truy vấn thời gian từ database bằng chính pool của backend. Lệnh này không cần khởi động HTTP server hay deploy.

Backend dùng node-postgres (pg). Biến môi trường của tiến trình được ưu tiên, tiếp theo là `.env.local` rồi `.env`. Không thêm tiền tố VITE_ hoặc commit thông tin đăng nhập.

Chạy `npm run user:create` trong terminal để tạo tài khoản. Nếu tên đăng nhập đã tồn tại, lệnh sẽ đổi mật khẩu và đăng xuất tài khoản đó trên mọi thiết bị.

## Chạy ứng dụng

```sh
npm run build
npm test
npm start
```

Mở http://localhost:3000 và chạy `npm run test:live` ở terminal khác để kiểm tra trang web và truy vấn thật qua API. Nếu đổi cổng, đặt cùng biến môi trường PORT ở cả hai terminal.

Khi phát triển, chạy `npm run dev` cho Express và `npm run dev:web` cho Vite ở hai terminal. Vite chuyển tiếp /api đến cổng 3000.

## Kiểm tra PostgreSQL

GET /api/health đọc thời gian từ PostgreSQL. API trả 200 kèm checkedAt nếu truy vấn thành công và 503 nếu thiếu cấu hình hoặc kết nối lỗi. Trang trạng thái cho phép thử lại. Thời gian chờ kết nối là 30 giây và giao diện đợi tối đa 60 giây.

`npm test` chạy Express với PGlite trong bộ nhớ và kiểm tra phản hồi khi kết nối lỗi. Bài kiểm tra này không cần tài khoản Neon. Để xác minh Neon, chạy `npm run test:live` với máy chủ dùng DATABASE_URL của nhánh production.
