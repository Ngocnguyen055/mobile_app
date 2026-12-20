export const projectAnswerMinLength = 2;
export const projectAnswerHistoryLimit = 4;
export const groundedAssistantFlow = "grounded-v2";

export type ProjectAnswerExchange = { question: string; answer: string };

export type AssistantEventDraft = {
  title: string;
  startsAt: string;
  endsAt: string;
  location?: string;
  projectId: string | null;
  requestId: string;
  reminderOffsets: number[];
  allDay: false;
};

export type DayMateGuideDestination =
  | { area: "project"; tab: "chat" | "tasks" | "calendar" | "discussion" | "documents" | "members" | "children" | "progress" | "resources" | "management" | "activity" }
  | { area: "account"; page: "settings" | "integrations" | "reminders" | "preferences" }
  | { area: "app"; view: "calendar" | "myTasks" | "projects" | "messages" | "notifications" };

export type ProjectAnswerSource = {
  id: string;
  kind: "project" | "task" | "task_list" | "event" | "event_list" | "post" | "file" | "message" | "help" | "account";
  title: string;
  excerpt: string;
  channelId?: string;
  projectId?: string;
  url?: string;
  projectTab?: "overview" | "members" | "resources" | "children" | "progress" | "tasks" | "activity";
  guideDestination?: DayMateGuideDestination;
};

export type ProjectAnswer = {
  change?: { entity: "event" | "project" | "task"; id: string; projectId: string | null; removed: boolean };
  immediateEligible?: boolean;
  answer: string | null;
  generation: "conversation" | "summary" | "answered" | "no_sources" | "sources_only" | "offline" | "disabled";
  sources: ProjectAnswerSource[];
  preferredName?: string | null;
  taskDraft?: { title: string; description: string };
  eventDraft?: AssistantEventDraft;
  eventAlternative?: Pick<AssistantEventDraft, "startsAt" | "endsAt">;
};
