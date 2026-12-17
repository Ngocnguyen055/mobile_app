import type { Express } from "express";
import { z } from "zod";
import { check, objectId } from "../http/validation.ts";
import { Project, ScheduleBaseline, Task } from "../models.ts";
import { HttpError, projectAccess, projectMemberIds, withWritableProject } from "../projectAccess.ts";
import { maxWeeklyCapacityMinutes } from "../../shared/projectWorkload.ts";
import { projectId } from "./mutations.ts";
import { recordActivity } from "./trackingModels.ts";

const capacityInput = z.object({ minutes: z.number().int().min(0).max(maxWeeklyCapacityMinutes).nullable() }).strict();

export function installProjectPlanningRoutes(app: Express) {
  const baselinePath = "/projects/:projectId/schedule-baseline";
  app.get(baselinePath, async (req, res) => {
    const access = await projectAccess(projectId(req), req.userId!);
    const baseline = await ScheduleBaseline.findById(access.project._id).select("-__v").lean();
    return res.json(baseline);
  });

  app.post(baselinePath, async (req, res) => {
    const baseline = await withWritableProject(projectId(req), req.userId!, async (access, session) => {
      const id = access.project._id;
      const existing = await ScheduleBaseline.findById(id).session(session);
      if (existing) return existing;

      const tasks = await Task.find({ project: id }).select("title startsAt dueAt").session(session).lean();
      if (!tasks.some((task) => task.dueAt))
        throw new HttpError(400, "Hãy đặt hạn cho ít nhất một công việc trước khi chốt kế hoạch gốc.");
      const [created] = await ScheduleBaseline.create([{
        _id: id,
        capturedBy: req.userId!,
        capturedAt: new Date(),
        tasks: tasks.map(({ _id, title, startsAt, dueAt }) => ({ taskId: _id, title, startsAt, dueAt })),
      }], { session });
      await recordActivity(String(id), req.userId!, "baseline_captured", session);
      return created;
    }, "manageProject");
    return res.json(baseline);
  });

  app.put("/projects/:projectId/workload-capacity/:memberId", async (req, res) => {
    const memberId = objectId.parse(req.params.memberId).toLowerCase();
    const { minutes } = check(capacityInput, req.body);
    await withWritableProject(projectId(req), req.userId!, async (access, session) => {
      if (!projectMemberIds(access.project).includes(memberId))
        throw new HttpError(400, "Người này không còn là thành viên của dự án.");
      const field = `workloadCapacity.${memberId}`;
      if ((access.project.workloadCapacity?.get(memberId) ?? null) !== minutes)
        await recordActivity(access.project.id, req.userId!, "capacity_changed", session, {
          assignee: memberId, previousCapacity: access.project.workloadCapacity?.get(memberId) ?? null, capacity: minutes,
        });
      await Project.updateOne({ _id: access.project._id },
        minutes === null ? { $unset: { [field]: 1 } } : { $set: { [field]: minutes } }, { session });
    }, "manageWorkload");
    return res.json({ minutes });
  });
}
