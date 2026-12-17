import { uiCopy } from "../services/language.ts";
import { useRef, useState } from "react";
import { listProjects, postProject } from "../services/api.ts";

import { initialFeedStatus } from "../types/index.ts";
import type { Project } from "../types/api.ts";
import {
  projectPageCount,
  type ProjectDateFilter,
  type ProjectOwnershipFilter,
} from "../utils/projectList.ts";

type UseProjectsOptions = {
  onOpenProject: (projectId: string) => Promise<unknown>;
};

export function useProjects({ onOpenProject }: UseProjectsOptions) {
  const loadRevision = useRef(0);
  const creationInFlight = useRef(false);
  const [projectStatus, setProjectStatus] = useState(initialFeedStatus);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectName, setProjectName] = useState("");
  const [projectKind, setProjectKind] =
    useState<Project["kind"]>("independent");
  const [projectKindFilter, setProjectKindFilter] = useState<Project["kind"]>("independent");
  const [projectPage, setProjectPage] = useState(0);
  const [projectSearch, setProjectSearch] = useState("");
  const [projectOwnershipFilter, setProjectOwnershipFilter] =
    useState<ProjectOwnershipFilter>("all");
  const [projectDateFilter, setProjectDateFilter] =
    useState<ProjectDateFilter>("all");
  const [projectDateAnchor, setProjectDateAnchor] = useState("");
  const [projectCreateVisible, setProjectCreateVisible] = useState(false);
  const [projectCreating, setProjectCreating] = useState(false);

  const setProjectRows = (rows: Project[]) => {
    setProjects(rows);
    setProjectPage((current) => Math.min(current, projectPageCount(rows) - 1));
  };

  const loadProjects = async () => {
    const revision = ++loadRevision.current;
    setProjectStatus((current) => ({ ...current, refreshing: true, failed: false }));
    try {
      const rows = await listProjects();
      if (revision === loadRevision.current) {
        setProjectRows(rows);
        setProjectStatus({ ready: true, refreshing: false, failed: false });
      }
      return rows;
    } catch (error) {
      if (revision === loadRevision.current)
        setProjectStatus((current) => ({ ...current, refreshing: false, failed: true }));
      throw error;
    }
  };

  const createProject = async () => {
    if (creationInFlight.current) return;
    if (!projectName.trim()) throw new Error(uiCopy("Vui lòng nhập tên dự án."));
    creationInFlight.current = true;
    setProjectCreating(true);
    try {
      const created = await postProject(projectName.trim(), projectKind);
      setProjectName("");
      setProjectCreateVisible(false);
      setProjectKindFilter(created.kind);
      setProjectPage(0);
      setProjects((current) => [created, ...current.filter((item) => item._id !== created._id)]);
      void loadProjects().catch(() => undefined);
      await onOpenProject(created._id);
    } finally {
      creationInFlight.current = false;
      setProjectCreating(false);
    }
  };

  const resetProjects = () => {
    loadRevision.current += 1;
    setProjectStatus(initialFeedStatus);
    setProjects([]);
    setProjectName("");
    setProjectKind("independent");
    setProjectKindFilter("independent");
    setProjectPage(0);
    setProjectSearch("");
    setProjectOwnershipFilter("all");
    setProjectDateFilter("all");
    setProjectDateAnchor("");
    setProjectCreateVisible(false);
    setProjectCreating(false);
  };

  return {
    projectStatus,
    projects,
    projectName,
    setProjectName,
    projectKind,
    setProjectKind,
    projectKindFilter,
    setProjectKindFilter,
    projectPage,
    setProjectPage,
    projectSearch,
    setProjectSearch,
    projectOwnershipFilter,
    setProjectOwnershipFilter,
    projectDateFilter,
    setProjectDateFilter,
    projectDateAnchor,
    setProjectDateAnchor,
    projectCreateVisible,
    setProjectCreateVisible,
    projectCreating,
    loadProjects,
    createProject,
    resetProjects,
  };
}
