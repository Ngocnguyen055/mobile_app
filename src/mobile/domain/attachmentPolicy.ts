import { uiCopy } from "../services/language.ts";
export const MAX_ATTACHMENT_COUNT = 3;
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

type AttachmentCandidate = {
  name?: string | null;
  size?: number | null;
};

export function attachmentValidationError(
  existingCount: number,
  selected: AttachmentCandidate[],
) {
  if (existingCount + selected.length > MAX_ATTACHMENT_COUNT)
    return uiCopy("Mỗi lần chỉ được chọn tối đa {0} tệp.", MAX_ATTACHMENT_COUNT);
  const oversized = selected.find(
    (file) => typeof file.size === "number" && file.size > MAX_ATTACHMENT_BYTES,
  );
  if (oversized)
    return uiCopy("Tệp “{0}” vượt quá 5 MiB.", oversized.name || uiCopy("đã chọn"));
  return null;
}
