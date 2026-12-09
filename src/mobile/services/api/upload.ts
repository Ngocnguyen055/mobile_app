import { uiCopy } from "../language.ts";
import { fetch as expoFetch } from "expo/fetch";
import { File } from "expo-file-system";
import { attachmentValidationError } from "../../domain/attachmentPolicy.ts";
import { API_URL, ApiError, getToken, readApiResponse } from "./client.ts";

export type UploadFile = {
  uri: string;
  name: string;
  mimeType?: string | null;
};

class UnreadableAttachment extends Error {
  constructor(name: string, cause?: unknown) {
    super(uiCopy("Không đọc được tệp “{0}”. Hãy chọn lại tệp đã lưu trên thiết bị.", name), { cause });
  }
}

function openAttachment(picked: UploadFile): File {
  try {
    const localFile = new File(picked.uri);
    if (localFile.exists) return localFile;
  } catch (error) {
    throw new UnreadableAttachment(picked.name, error);
  }
  throw new UnreadableAttachment(picked.name);
}

function attachmentPart(picked: UploadFile): File {
  const localFile = openAttachment(picked);
  const sizeError = attachmentValidationError(0, [{ name: picked.name, size: localFile.size }]);
  if (sizeError) throw new Error(sizeError);
  const type = picked.mimeType?.split(";")[0].trim().toLowerCase() || localFile.type || "application/octet-stream";
  const read = localFile.bytes.bind(localFile);

  // DocumentPicker copies to cache with a generated filename. Send the selected name.
  return Object.defineProperties(localFile, {
    name: { value: picked.name },
    type: { value: type },
    bytes: {
      value: async () => {
        try {
          return await read();
        } catch (error) {
          throw new UnreadableAttachment(picked.name, error);
        }
      },
    },
  });
}

export async function uploadAttachments<T>(
  path: string,
  fields: Record<string, string>,
  files: UploadFile[],
): Promise<T> {
  const validationError = attachmentValidationError(0, files);
  if (validationError) throw new Error(validationError);
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  for (const file of files) form.append("files", attachmentPart(file));

  const token = getToken();
  try {
    const response = await expoFetch(`${API_URL}${path}`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    return await readApiResponse<T>(path, response);
  } catch (error) {
    if (error instanceof UnreadableAttachment) throw error;
    if (!(error instanceof ApiError)) {
      throw new Error(uiCopy("Chưa nhận được phản hồi khi tải tệp lên. Hãy kiểm tra kết nối với máy chủ rồi thử lại."), { cause: error });
    }
    if (error.message === "unsupported attachment type") {
      throw new ApiError(uiCopy("Định dạng tệp chưa được hỗ trợ. Bạn có thể chọn ảnh JPG, PNG, WebP hoặc tài liệu PDF, Word, Excel."), error.status, error.path, error.code);
    }
    throw error;
  }
}
