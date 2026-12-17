export function isProjectGroup(project: { kind?: string | null; parentProject?: unknown }) {
  return project.kind === "hierarchical" && !project.parentProject;
}
