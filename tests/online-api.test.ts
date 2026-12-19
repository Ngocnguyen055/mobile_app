import { describe, expect, it } from "vitest";
import { classroomOrigin } from "../shared/onlineApi.ts";

describe("classroom API setup", () => {
  it("normalizes the Render name or a copied dashboard address", () => {
    expect(classroomOrigin("daymate-api")).toBe("https://daymate-api.onrender.com");
    expect(classroomOrigin("  HTTPS://DayMate-api-2ABC.onrender.com/  "))
      .toBe("https://daymate-api-2abc.onrender.com");
  });
  it.each(["", "http://daymate-api.onrender.com", "https://daymate-api.onrender.com:443",
    "https://user@daymate-api.onrender.com", "daymate-api.onrender.com.example.org",
    "https://daymate-api.onrender.com/path", "https://daymate-api.onrender.com?x=1",
    "daymate-api.other.onrender.com", "127.0.0.1", "daymate-api-other.com"])
  ("rejects %j", (address) => expect(classroomOrigin(address)).toBeNull());
});
