// Match bcrypt's UTF-8 byte limit on the API and in React Native.
export function fitsNewPassword(value: string): boolean {
  let bytes = 0;
  for (const char of value) {
    const point = char.codePointAt(0)!;
    bytes += point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
    if (bytes > 72) return false;
  }
  return true;
}
