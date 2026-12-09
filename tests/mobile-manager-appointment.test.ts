import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Project, ProjectChildSummary, User } from "../src/mobile/types/api.ts";

const mocks = vi.hoisted(() => ({
  state: [] as unknown[],
  renderIndex: 0,
  appoint: vi.fn(async (_projectId: string, _userId: string, _version: number) => undefined),
}));

vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useState: (initial: unknown) => {
    const index = mocks.renderIndex++;
    if (!(index in mocks.state)) mocks.state[index] = initial;
    return [
      mocks.state[index],
      (value: unknown) => { mocks.state[index] = value; },
    ];
  },
  useEffect: vi.fn(),
}));
vi.mock("../src/mobile/services/api.ts", () => ({
  appointProjectManager: mocks.appoint,
  addProjectMember: vi.fn(),
  getProject: vi.fn(),
  removeProjectMember: vi.fn(),
}));

import { useProjectManagement } from "../src/mobile/hooks/useProjectManagement.ts";

const an: User = { _id: "an", name: "An", email: "an@example.test" };
const chi: User = { _id: "chi", name: "Chi", email: "chi@example.test" };
const database: ProjectChildSummary = {
  _id: "database",
  name: "Database",
  description: "",
  managerId: chi._id,
  manager: null,
  memberCount: 2,
  archived: false,
  version: 4,
  accessible: true,
  managedByMe: false,
  progress: { total: 0, done: 0, overdue: 0, percent: 0 },
};
const root: Project = {
  _id: "root",
  name: "Dự án tổng",
  description: "",
  owner: "director",
  members: [an, chi],
  plannedHours: 0,
  actualHours: 0,
  plannedBudget: 0,
  spentBudget: 0,
  kind: "hierarchical",
  parentProject: null,
  rootProject: "root",
  children: [database],
  myRole: "DIRECTOR",
  version: 1,
  archived: false,
  permissions: {
    manageMembers: true,
    manageTasks: true,
    manageProject: true,
    moderate: true,
    manageResources: true,
    createChildren: true,
    appointManager: false,
  },
};

function management(project = root) {
  mocks.renderIndex = 0;
  return useProjectManagement({
    project,
    currentUserId: root.owner,
    onChanged: async () => undefined,
    onError: vi.fn(),
  });
}

describe("project manager appointment confirmation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.state.length = 0;
  });

  it("keeps the selected member when cancelling and saves only on confirmation", async () => {
    management().setAppoint(an);
    management().requestManagerAppointment(database, an);

    expect(management().managerAppointment).toMatchObject({
      target: { name: "Database" },
      currentManagerName: "Chi",
      member: an,
    });
    expect(mocks.appoint).not.toHaveBeenCalled();

    management().closeManagerAppointment();
    expect(management().managerAppointment).toBeNull();
    expect(management().appoint).toEqual(an);
    expect(mocks.appoint).not.toHaveBeenCalled();

    management().requestManagerAppointment(database, an);
    await management().confirmManagerAppointment();
    expect(mocks.appoint).toHaveBeenCalledExactlyOnceWith(database._id, an._id, database.version);
    expect(management().managerAppointment).toBeNull();
    expect(management().appoint).toBeNull();
  });

  it("opens the same confirmation from the project detail", () => {
    const detail: Project = {
      ...root,
      _id: database._id,
      name: database.name,
      parentProject: root._id,
      manager: chi._id,
      version: database.version,
    };
    management(detail).requestManagerAppointment(detail, an);
    const controller = management(detail);
    expect(controller.managerAppointment?.currentManagerName).toBe("Chi");
    expect(controller.appoint).toBeNull();
    expect(mocks.appoint).not.toHaveBeenCalled();
  });

  it("shows a failed save in the confirmation so it can be retried", async () => {
    mocks.appoint.mockRejectedValueOnce(new Error("Không thể lưu"));
    management().requestManagerAppointment(database, an);
    await management().confirmManagerAppointment();

    expect(management().managerAppointment?.member).toEqual(an);
    expect(management().appointmentError).toBe("Không thể lưu");
    await management().confirmManagerAppointment();
    expect(management().managerAppointment).toBeNull();
    expect(management().appointmentError).toBe("");
  });

  it("skips a no-op and saves immediately when the position is vacant", async () => {
    management().requestManagerAppointment(database, chi);
    expect(management().managerAppointment).toBeNull();
    expect(mocks.appoint).not.toHaveBeenCalled();

    await management().requestManagerAppointment({ ...database, managerId: "" }, an);
    expect(management().managerAppointment).toBeNull();
    expect(mocks.appoint).toHaveBeenCalledExactlyOnceWith(database._id, an._id, database.version);
  });
});
