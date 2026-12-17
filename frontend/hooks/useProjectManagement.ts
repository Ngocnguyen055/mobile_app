import { uiCopy } from "../services/language.ts";
import { useEffect, useState } from "react";
import {
  idOf,
  managedProjectsForMember,
  orderedProjectMembers,
} from "../domain/projectPolicy.ts";
import {
  appointProjectManager,
  getProject,
  removeProjectMember,
} from "../services/api.ts";
import type { Project, ProjectChildSummary, User } from "../types/api.ts";
import { errorMessage } from "../utils/errors.ts";

type AppointmentTarget = Pick<Project, "_id" | "name" | "version">;

type ManagerAppointment = {
  target: AppointmentTarget;
  member: User;
  currentManagerName: string;
};

export type ProjectManagementOptions = {
  project: Project;
  currentUserId: string;
  onChanged: () => Promise<unknown>;
  onError: (error: string) => void
};
export function useProjectManagement({
  project,
  currentUserId,
  onChanged,
  onError,
}: ProjectManagementOptions) {
  const [root, setRoot] = useState<Project | null>(null);
  const [manager, setManager] = useState("");
  const [appoint, setAppoint] = useState<User | null>(null);
  const [managerAppointment, setManagerAppointment] =
    useState<ManagerAppointment | null>(null);
  const [appointmentError, setAppointmentError] = useState("");
  const [remove, setRemove] = useState<User | null>(null);
  const [replacements, setReplacements] = useState<Record<string, string>>({});
  const [replacementCandidates, setReplacementCandidates] = useState<Record<string, User[]>>({});
  const [replacementError, setReplacementError] = useState("");
  const [reassign, setReassign] = useState("");
  const [busy, setBusy] = useState(false);
  const [projectName, setProjectName] = useState(project.name);
  const [description, setDescription] = useState(project.description || "");
  const [restoreChildren, setRestoreChildren] = useState(false);
  const members = orderedProjectMembers(project, currentUserId);
  const children = (project.children || []).filter(
    (child): child is ProjectChildSummary => "managerId" in child,
  );
  const rootMembers = (
    project.parentProject ? root?.members || [] : project.members
  ).filter((m): m is User => typeof m !== "string");
  const writable = !project.archived;
  const requiredReplacements = remove
    ? managedProjectsForMember(project, remove._id)
    : [];
  useEffect(() => {
    setReplacements({});
    setReplacementCandidates({});
    setReplacementError("");
    if (!remove || !requiredReplacements.length) return;
    let current = true;
    void Promise.all(requiredReplacements.map(async (scope) => {
      const detail = scope._id === project._id ? project : await getProject(scope._id);
      const eligible = orderedProjectMembers(detail, currentUserId).filter(
        (member) => member._id !== remove._id,
      );
      return [scope._id, eligible] as const;
    })).then((entries) => {
      if (current) setReplacementCandidates(Object.fromEntries(entries));
    }).catch(() => {
      if (current) setReplacementError(uiCopy("Chưa tải được thành viên dự án con. Hãy mở lại để thử lại."));
    });
    return () => { current = false; };
  }, [project._id, project.version, remove?._id, currentUserId]);
  useEffect(() => {
    setProjectName(project.name);
    setDescription(project.description || "");
    if (project.parentProject)
      void getProject(project.rootProject)
        .then(setRoot)
        .catch((e) => onError(String(e)));
    else setRoot(project);
    setManager(idOf(project.manager));
  }, [project._id, project.version]);
  const run = async (
    action: () => Promise<unknown>,
    handleError?: (message: string) => void,
    refresh = true,
  ) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      if (refresh) await onChanged();
    } catch (e) {
      const message = errorMessage(e);
      if (handleError) handleError(message);
      else onError(message);
    } finally {
      setBusy(false);
    }
  };
  const saveManagerAppointment = (target: AppointmentTarget, member: User) => {
    setAppointmentError("");
    let saved = false;
    return run(
      async () => {
        await appointProjectManager(target._id, member._id, target.version);
        saved = true;
        setManagerAppointment(null);
        setAppoint(null);
      },
      (message) => {
        if (!saved && (appoint || managerAppointment)) setAppointmentError(message);
        else onError(message);
      },
    );
  };

  const requestManagerAppointment = (
    target: Project | ProjectChildSummary,
    member: User,
  ) => {
    const currentManagerId =
      "managerId" in target ? target.managerId : idOf(target.manager);
    if (busy || target.archived || currentManagerId === member._id) return;
    if (!currentManagerId) return saveManagerAppointment(target, member);

    const currentManagerName =
      ("managerId" in target ? target.manager?.name : undefined) ||
      members.find((candidate) => candidate._id === currentManagerId)?.name ||
      rootMembers.find((candidate) => candidate._id === currentManagerId)?.name ||
      uiCopy("Người phụ trách hiện tại");
    setAppointmentError("");
    setManagerAppointment({ target, member, currentManagerName });
  };

  const confirmManagerAppointment = () => {
    if (busy || !managerAppointment) return;
    return saveManagerAppointment(managerAppointment.target, managerAppointment.member);
  };

  const closeManagerAppointment = () => {
    if (busy) return;
    setAppointmentError("");
    if (managerAppointment) setManagerAppointment(null);
    else setAppoint(null);
  };
  const removeMember = async () => {
    if (!remove) return;
    await removeProjectMember(project._id, remove._id, {
      version: project.version, reassignTo: reassign || null,
      replacementManagers: requiredReplacements.map(p => ({ projectId: p._id, userId: replacements[p._id] })),
    });
    setRemove(null);
    setReplacements({});
    setReassign("");
  };
  return {
    root,
    setRoot,
    manager,
    setManager,
    appoint,
    setAppoint,
    remove,
    setRemove,
    replacements,
    setReplacements,
    replacementCandidates,
    replacementError,
    reassign,
    setReassign,
    busy,
    setBusy,
    projectName,
    setProjectName,
    description,
    setDescription,
    restoreChildren,
    setRestoreChildren,
    members,
    children,
    rootMembers,
    writable,
    requiredReplacements,
    run,
    managerAppointment,
    appointmentError,
    requestManagerAppointment,
    confirmManagerAppointment,
    closeManagerAppointment,
    removeMember,
  };
}
