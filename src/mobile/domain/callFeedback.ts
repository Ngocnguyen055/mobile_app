import { uiCopy } from "../services/language.ts";
import { ConnectionError, ConnectionErrorReason } from "livekit-client";

export function describeCallConnectionError(error: Error) {
  if (error instanceof ConnectionError) {
    switch (error.reason) {
      case ConnectionErrorReason.NotAllowed:
        return uiCopy("Máy chủ cuộc gọi từ chối phiên này. Hãy thử lại để lấy quyền vào phòng mới.");
      case ConnectionErrorReason.Timeout:
        return uiCopy("Kết nối quá thời gian chờ. Hãy kiểm tra mạng rồi thử lại. Nếu đang chạy local, kiểm tra LiveKit và cổng truyền âm thanh, hình ảnh.");
      case ConnectionErrorReason.ServerUnreachable:
      case ConnectionErrorReason.ServiceNotFound:
      case ConnectionErrorReason.WebSocket:
        return uiCopy("Thiết bị chưa liên lạc được với LiveKit. Hãy kiểm tra mạng. Nếu đang chạy local, mở máy chủ cuộc gọi rồi thử lại.");
    }
  }
  return uiCopy("Cuộc gọi chưa kết nối được. Hãy thử lại hoặc tiếp tục trao đổi trong kênh.");
}
