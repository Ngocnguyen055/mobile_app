import mongoose from "mongoose";
import { createApi } from "./app.ts";
import { readGoogleCalendarConfig } from "./calendar/googleClient.ts";
import { startGoogleCalendarSync } from "./calendar/googleSync.ts";
import "./config.ts";
import { startDeadlineNotifications } from "./notifications.ts";
import { startChatCallCleanup } from "./projects/callPresence.ts";
export { createApi } from "./app.ts";

if (process.argv[1]?.endsWith("index.ts")) {
  const googleCalendar = readGoogleCalendarConfig();
  if (process.env.NODE_ENV === "production" && !process.env.MONGO_URL)
    throw new Error("MONGO_URL is required in production");
  await mongoose.connect(process.env.MONGO_URL || "mongodb://127.0.0.1:27017/student_planner", {
    maxPoolSize: 12,
  });
  const stopDeadlineNotifications = startDeadlineNotifications();
  const stopChatCallCleanup = startChatCallCleanup();
  process.once("SIGINT", stopChatCallCleanup);
  process.once("SIGTERM", stopChatCallCleanup);
  const stopGoogleCalendarSync = startGoogleCalendarSync(googleCalendar);
  process.once("SIGINT", stopDeadlineNotifications);
  process.once("SIGTERM", stopDeadlineNotifications);
  process.once("SIGINT", stopGoogleCalendarSync);
  process.once("SIGTERM", stopGoogleCalendarSync);
  createApi(googleCalendar).listen(Number(process.env.PORT || process.env.API_PORT || 4000), "0.0.0.0", () =>
    console.log("[api] listening"),
  );
}
