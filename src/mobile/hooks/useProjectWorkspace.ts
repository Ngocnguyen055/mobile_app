import { uiCopy } from "../services/language.ts";
import type { PreviewFile } from "../components/ui/AttachmentPreview.tsx";
import { useRef, useState } from "react";
import {
  getDiscussions,
  getProject,
  getProjectDocuments,
  getProjectEvents,
  getProjectProgress,
  getProjectTasks,
  loadProjectChatGroups,
  projectDocumentUrl,
  updateProjectResources,
} from "../services/api.ts";

import { parseResourceAmount, projectResourceValues, sameResourceValues } from "../utils/projectResources.ts";
import { ensureCachedProjectDocument } from "../services/attachmentCache.ts";
import type {
  CalendarEvent,
  Discussion,
  DocumentRow,
  Progress,
  Project,
} from "../types/api.ts";

type UseProjectWorkspaceOptions = {
  currentUserId?: string;
  onPreviewFile: (file: PreviewFile) => void;
};

export function useProjectWorkspace({
  currentUserId,
  onPreviewFile,
}: UseProjectWorkspaceOptions) {
  const projectRef = useRef<Project | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [discussions, setDiscussions] = useState<Discussion[]>([]);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [resourceDraft, setResourceDraft] = useState<{ projectId: string; base: string[]; values: string[] } | null>(null);
  const [savingResources, setSavingResources] = useState(false);
  const resourceSaveInFlight = useRef(false);
  const draft = resourceDraft && resourceDraft.projectId === project?._id ? resourceDraft : null;
  const savedResources = project ? projectResourceValues(project) : [];
  const resourceValues = draft?.values ?? savedResources;
  const resourceConflict = !!draft && !sameResourceValues(savedResources, draft.base);
  const resourceDirty = !!draft && !sameResourceValues(draft.values, savedResources);

  const loadProjectWorkspace = async (projectId: string, requiredTaskId?: string) => {
    const [
      projectRow,
      chatGroupRows,
      taskRows,
      eventRows,
      discussionRows,
      documentRows,
      stats,
    ] = await Promise.all([
      getProject(projectId),
      loadProjectChatGroups(projectId),
      getProjectTasks(projectId),
      getProjectEvents(projectId),
      getDiscussions(projectId),
      getProjectDocuments(projectId),
      getProjectProgress(projectId),
    ]);
    if (requiredTaskId && !taskRows.some((task) => task._id === requiredTaskId))
      throw new Error(uiCopy("Công việc không còn tồn tại hoặc bạn không còn quyền xem."));
    const current = projectRef.current;
    const loadedProject = current?._id === projectId && current.version > projectRow.version
      ? current
      : projectRow;
    projectRef.current = loadedProject;
    setProject(loadedProject);
    setEvents(eventRows);
    setDiscussions(discussionRows);
    setDocuments(documentRows);
    setProgress(stats);
    return { project: loadedProject, chatGroups: chatGroupRows, tasks: taskRows, events: eventRows };
  };

  const resetProjectWorkspace = () => {
    projectRef.current = null;
    setProject(null);
    setEvents([]);
    setDiscussions([]);
    setDocuments([]);
    setProgress(null);
    setResourceDraft(null);
  };

  const setResourceValue = (index: number, value: string) => {
    if (!project || resourceSaveInFlight.current) return;
    const projectId = project._id;
    setResourceDraft((current) => {
      const previous = current?.projectId === projectId ? current : null;
      const base = previous?.base ?? savedResources;
      const values = (previous?.values ?? savedResources).map((item, i) => i === index ? value : item);
      return { projectId, base, values };
    });
  };

  const saveResources = async () => {
    const current = projectRef.current;
    if (!current || !draft || current._id !== draft.projectId || resourceSaveInFlight.current) return;
    if (!sameResourceValues(projectResourceValues(current), draft.base))
      throw new Error(uiCopy("Số liệu nguồn lực đã thay đổi. Kiểm tra số liệu mới trước khi lưu."));
    const [plannedHours, actualHours, plannedBudget, spentBudget] = draft.values.map(parseResourceAmount);
    if (plannedHours == null || actualHours == null || plannedBudget == null || spentBudget == null)
      throw new Error(uiCopy("Nhập đủ giờ và ngân sách bằng số từ 0 trở lên."));
    resourceSaveInFlight.current = true;
    setSavingResources(true);
    try {
      const saved = await updateProjectResources(current._id, {
        plannedHours, actualHours, plannedBudget, spentBudget, version: current.version,
      });
      if (projectRef.current?._id === saved._id && projectRef.current.version <= saved.version) {
        projectRef.current = saved;
        setProject(saved);
      }
      setResourceDraft((pending) => pending === draft ? null : pending);
    } finally {
      resourceSaveInFlight.current = false;
      setSavingResources(false);
    }
  };

  const downloadDocument = async (document: DocumentRow, sourceId = project?._id) => {
    if (!sourceId || !currentUserId) return;
    const uri = await ensureCachedProjectDocument(
      currentUserId,
      sourceId,
      document,
      projectDocumentUrl(sourceId, document._id),
    );
    onPreviewFile({ userId: currentUserId, uri, name: document.name, mime: document.mime });
  };

  return {
    project,
    projectRef,
    events,
    discussions,
    documents,
    progress,
    resourceValues,
    resourceConflict,
    resourceDirty,
    savingResources,
    resetResourceDraft: () => setResourceDraft(null),
    loadProjectWorkspace,
    resetProjectWorkspace,
    setResourceValue,
    saveResources,
    downloadDocument,
  };
}
