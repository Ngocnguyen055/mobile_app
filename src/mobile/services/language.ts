import { createContext, useContext } from "react";
import englishCopy from "./englishCopy.json";

export type AppLanguage = "vi" | "en";
export const LanguageContext = createContext<AppLanguage>("vi");
let activeLanguage: AppLanguage = "vi";
const english: Readonly<Record<string, string>> = englishCopy;

export function setUiLanguage(language: AppLanguage) {
  activeLanguage = language;
}

type CopyValue = string | number | boolean | null | undefined;

export function formatCopy(language: AppLanguage, text: string, values: readonly CopyValue[] = []) {
  const template = language === "en" && Object.hasOwn(english, text) ? english[text] : text;
  return values.length ? template.replace(/\{(\d+)\}/g, (slot, index) =>
    Number(index) < values.length ? String(values[Number(index)]) : slot) : template;
}

export function uiCopy(text: string, ...values: CopyValue[]) {
  return formatCopy(activeLanguage, text, values);
}

export function useUiCopy() {
  const language = useContext(LanguageContext);
  return (text: string, ...values: CopyValue[]) => formatCopy(language, text, values);
}

// These strings are emitted by application services. Interpolated titles and names
// are kept verbatim, including text entered by the user.
const systemPatterns = Object.keys(english).filter((text) =>
  /\{\d+\}/.test(text) && /\p{L}{3}/u.test(text),
).map((text) => {
  const slots: number[] = [];
  const pattern = text.split(/(\{\d+\})/).map((part) => {
    const match = /^\{(\d+)\}$/.exec(part);
    if (match) { slots.push(Number(match[1])); return "([\\s\\S]*?)"; }
    return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }).join("");
  return { text, slots, pattern: new RegExp(`^${pattern}$`) };
});

export function translateSystemCopy(language: AppLanguage, message: string) {
  if (language === "vi") return Object.hasOwn(vietnameseErrors, message) ? vietnameseErrors[message] : message;
  if (!message) return message;
  if (Object.hasOwn(english, message)) return english[message];
  for (const { text, slots, pattern } of systemPatterns) {
    const matches = pattern.exec(message);
    if (!matches) continue;
    const values: string[] = [];
    slots.forEach((index, position) => { values[index] = matches[position + 1]; });
    return formatCopy(language, text, values);
  }
  return message;
}

const vietnameseErrors: Readonly<Record<string, string>> = {
  "Network request failed": "Không thể kết nối máy chủ. Hãy kiểm tra mạng rồi thử lại.",
  "invalid ID": "Mã định danh không hợp lệ.",
  "invalid credentials": "Email hoặc mật khẩu chưa đúng.",
  "email already used": "Email này đã được đăng ký.",
  "project access denied": "Bạn không có quyền truy cập dự án này.",
  "project chat access denied": "Bạn không có quyền truy cập kênh này.",
  "project not found": "Không tìm thấy dự án.",
  "project archived": "Dự án đã được lưu trữ.",
  "project archived; read only": "Dự án đã được lưu trữ và chỉ có thể xem.",
  "chat group was deleted": "Kênh đã bị xóa.",
  "direct chat is not allowed": "Bạn không thể nhắn tin cho người dùng này.",
  "event not found": "Không tìm thấy sự kiện.",
  "end must be after start": "Thời gian kết thúc phải sau thời gian bắt đầu.",
  "attachment not found": "Không tìm thấy tệp đính kèm.",
  "attachment content not found": "Không tìm thấy nội dung tệp đính kèm.",
  "unsupported attachment type": "Định dạng tệp đính kèm chưa được hỗ trợ.",
  "task not found": "Không tìm thấy công việc.",
  "user not found": "Không tìm thấy người dùng.",
};

export function uiSystemCopy(message: string) {
  return translateSystemCopy(activeLanguage, message);
}

export function useLanguage() {
  const language = useContext(LanguageContext);
  const t = (vi: string, en: string) => language === "en" ? en : vi;
  return { language, t };
}
