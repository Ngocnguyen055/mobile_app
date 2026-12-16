import { useState, useCallback } from "react";
import type { AppRouterProps } from "./appRouterTypes.ts";
import type { Discussion } from "../types/api.ts";
import DayMateSearch from "../components/ui/DayMateSearch.tsx";
import DiscussionThread from "../components/discussion/DiscussionThread.tsx";
import { getSearchPost, getSearchFile } from "../services/api/search.ts";

type SearchProps = Pick<AppRouterProps, "projectsController" | "workspaceController" | "runAction" | "onOpenProject"
  | "onSelectProjectTab" | "tasksController" | "onOpenCalendarEvent" | "user" | "mainView"> & {
  searchOpen: boolean;
  onClose: () => void;
};

export default function SearchOverlay({ user, mainView, workspaceController, projectsController, tasksController,
  searchOpen, onClose, runAction, onOpenProject, onSelectProjectTab, onOpenCalendarEvent }: SearchProps) {
  const project = workspaceController.project;
  const inProject = mainView === "project";
  const [searchPost, setSearchPost] = useState<{ project: string; post: Discussion } | null>(null);
  const updateSearchCount = useCallback((count: number) => {
    setSearchPost(previous => previous && { ...previous, post: { ...previous.post, commentCount: count } });
  }, []);
  return <>
    {inProject && project && searchPost?.project === project._id && <DiscussionThread post={searchPost.post}
      project={project} userId={user._id} onCountChange={updateSearchCount} onClose={() => setSearchPost(null)}
      onDownload={file => runAction(() => workspaceController.downloadDocument(file))} />}
    {searchOpen && <DayMateSearch projects={projectsController.projects} onClose={onClose} onProject={(id) => runAction(() => onOpenProject(id))}
      onPost={(id, postId) => runAction(async () => {
        await onOpenProject(id);
        const post = await getSearchPost(id, postId);
        if (workspaceController.projectRef.current?._id !== id) return;
        onSelectProjectTab("discussion");
        setSearchPost({ project: id, post });
      })}
      onFile={(id, fileId) => runAction(async () => {
        const file = await getSearchFile(id, fileId);
        await workspaceController.downloadDocument(file, id);
      })}
      onTask={(task) => runAction(() => tasksController.openTaskFromCalendar(task))}
      onEvent={(event) => runAction(() => onOpenCalendarEvent(event))} />}
  </>;
}
