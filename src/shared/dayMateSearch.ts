export const dayMateSearchMinLength = 2;
export const dayMateSearchMaxLength = 80;

type SearchTitle = { _id: string; title: string };

export type DayMateSearchResults<Event extends SearchTitle> = {
  projects: { _id: string; name: string }[];
  tasks: (SearchTitle & { project: string })[];
  events: Event[];
  posts: (SearchTitle & { project: string })[];
  files: { _id: string; name: string; project: string }[];
  more: boolean;
};
