import { Event, Task } from "../models.ts";
import { accessibleProjectIds } from "../projectAccess.ts";
import { googlePreviewForUser } from "./googleInbound.ts";

/** Read the same calendar data for the calendar screen and the assistant. */
export async function readCalendarFeed(userId: string, from?: Date, to?: Date, googleEnabled = false) {
  const projectIds = await accessibleProjectIds(userId);
  const pointRange = { $ne: null, ...(from && { $gte: from }), ...(to && { $lt: to }) };
  const taskTimes = [
    { dueAt: pointRange },
    { dueAt: null, startsAt: pointRange },
    ...(to ? [{ startsAt: { $ne: null, $lt: to }, dueAt: { $gte: to } }] : []),
  ];
  const time = {
    ...(from && { endsAt: { $gt: from } }),
    ...(to && { startsAt: { $lt: to } }),
  };
  const eventAccess: Record<string, unknown>[] = [{ project: null, createdBy: userId }];
  if (projectIds.length) eventAccess.push({ project: { $in: projectIds } });
  const [tasks, events, imported] = await Promise.all([
    Task.find({ project: { $in: projectIds }, assignee: userId, $or: taskTimes })
      .sort({ dueAt: 1 }).populate("project", "name archived").populate("assignee", "name email").select("-__v"),
    Event.find({ $and: [{ $or: eventAccess }, time] })
      .sort({ startsAt: 1 }).populate("project", "name archived").select("-__v"),
    googleEnabled ? googlePreviewForUser(userId, from, to) : [],
  ]);
  return { tasks, events: [...events, ...imported].sort((a, b) => +a.startsAt - +b.startsAt) };
}
