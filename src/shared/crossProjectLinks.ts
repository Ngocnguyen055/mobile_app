import type { TaskWorkflowStatus } from "./taskDependencyProgress.ts";

export type CrossProjectTask = {
  _id: string;
  projectId: string;
  projectName: string;
  title: string;
  status: TaskWorkflowStatus;
};

export type CrossProjectLink = {
  _id: string;
  predecessor: CrossProjectTask | null;
};

export type CrossProjectLinks = { links: CrossProjectLink[]; editable: boolean };
