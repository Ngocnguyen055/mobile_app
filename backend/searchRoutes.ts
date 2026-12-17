import type { Express } from "express";
import { z } from "zod";
import { Types } from "mongoose";
import { dayMateSearchMaxLength, dayMateSearchMinLength } from "../shared/dayMateSearch.ts";
import { Discussion, Document, Event, Project, Task } from "./models.ts";
import { accessibleProjectIds } from "./projectAccess.ts";

const querySchema = z.string().trim().min(dayMateSearchMinLength).max(dayMateSearchMaxLength);
const resultLimit = 12;
const queryTimeout = 2_000;
const vietnamese: Readonly<Record<string, string>> = {
  a: "aàáảãạăằắẳẵặâầấẩẫậ", d: "dđ", e: "eèéẻẽẹêềếểễệ", i: "iìíỉĩị",
  o: "oòóỏõọôồốổỗộơờớởỡợ", u: "uùúủũụưừứửữự", y: "yỳýỷỹỵ",
};

function titlePattern(query: string) {
  const normalized = query.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");
  const escaped = [...normalized].map((character) => {
    const accents = vietnamese[character];
    return accents ? `[${accents}]` : character.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }).join("");
  return new RegExp(escaped, "i");
}

export function installSearchRoutes(app: Express) {
  app.get("/search", async (req, res) => {
    const search = titlePattern(querySchema.parse(req.query.q));
    const page = z.coerce.number().int().min(0).max(999).default(0).parse(req.query.page);
    const offset = resultLimit * page;
    const userId = req.userId!;
    const ids = await accessibleProjectIds(userId);
    const scope = { $in: ids };
    const [projects, tasks, events, posts, files] = await Promise.all([
      Project.find({ _id: scope, name: search, deletedAt: null }).select("name")
        .sort({ name: 1, _id: 1 }).skip(offset).limit(resultLimit + 1).maxTimeMS(queryTimeout).lean(),
      Task.find({ project: scope, title: search }).select("title project")
        .sort({ updatedAt: -1, _id: 1 }).skip(offset).limit(resultLimit + 1).maxTimeMS(queryTimeout).lean(),
      Event.find({ title: search, $or: [{ project: null, createdBy: userId }, { project: scope }] })
        .select("title project createdBy startsAt endsAt kind note location allDay reminderOffsets")
        .sort({ startsAt: -1, _id: 1 }).skip(offset).limit(resultLimit + 1).maxTimeMS(queryTimeout).lean(),
      // Global search shows published posts only. Moderation stays in the project.
      Discussion.find({ project: scope, hidden: { $ne: true }, title: search }).select("title project")
        .sort({ createdAt: -1, _id: 1 }).skip(offset).limit(resultLimit + 1).maxTimeMS(queryTimeout).lean(),
      Document.aggregate([
        { $match: { project: { $in: ids.map(id => new Types.ObjectId(id)) }, name: search } },
        { $project: { name: 1, project: 1, post: 1, createdAt: 1 } },
        { $lookup: { from: Discussion.collection.name, localField: "post", foreignField: "_id",
          pipeline: [{ $match: { hidden: { $ne: true } } }, { $project: { project: 1 } }], as: "published" } },
        { $match: { $or: [{ post: null }, { $expr: { $in: ["$project", "$published.project"] } }] } },
        { $sort: { createdAt: -1, _id: 1 } }, { $skip: offset }, { $limit: resultLimit + 1 },
        { $project: { name: 1, project: 1 } },
      ]).option({ maxTimeMS: queryTimeout }),
    ]);
    const more = page < 999 && [projects, tasks, events, posts, files].some(rows => rows.length > resultLimit);
    res.json({ projects: projects.slice(0, resultLimit), tasks: tasks.slice(0, resultLimit),
      events: events.slice(0, resultLimit), posts: posts.slice(0, resultLimit), files: files.slice(0, resultLimit), more });
  });
}
