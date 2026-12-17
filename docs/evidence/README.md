# Bằng chứng kiểm thử

Mỗi tệp ghi lại kết quả của phiên bản DayMate tại ngày trong tên tệp.

## Quy tắc bổ sung bằng chứng

- Tên file có ngày chạy thật.
- File text ghi command, exit code, môi trường và giới hạn của kết quả.
- Ảnh không được dùng để suy ra chức năng ở ngoài khung hình.
- Export JavaScript không được ghi thành build/cài APK thành công.
- Test mock không được ghi thành Atlas/transaction thật.
- Chat offline cần ảnh/log của hai tài khoản trên hai thiết bị/emulator.
- Khi kiểm tra Google Calendar, ghi lại quyền đã cấp, chiều đồng bộ và thời điểm mục xuất hiện trên hai lịch. Với cuộc gọi nhóm, ghi thiết bị, môi trường LiveKit và thao tác đã thử.

Các bằng chứng còn thiếu được liệt kê trong [test-plan.md](../test-plan.md) và [demo-script.md](../demo-script.md).
