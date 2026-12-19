
export function classroomOrigin(input: string): string | null {
  const value = input.trim().toLowerCase();
  const match = /^(?:https:\/\/)?(daymate-api(?:-[a-z0-9]{1,32})?)(?:\.onrender\.com)?\/?$/.exec(value);
  return match ? `https://${match[1]}.onrender.com` : null;
}
