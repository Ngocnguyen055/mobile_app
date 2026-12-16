import type { DayMateSearchResults } from "../../../shared/dayMateSearch.ts";
import type { CalendarEvent, Discussion, DocumentRow } from "../../types/api.ts";
import { api } from "./client.ts";

export const searchDayMate = (query: string, signal?: AbortSignal, page = 0) =>
  api<DayMateSearchResults<CalendarEvent>>(`/search?q=${encodeURIComponent(query)}&page=${page}`, { signal });

export const getSearchPost = (project: string, id: string) =>
  api<Discussion>(`/projects/${project}/discussions/${id}`);
export const getSearchFile = (project: string, id: string) =>
  api<DocumentRow>(`/projects/${project}/documents/${id}?metadata=1`);
