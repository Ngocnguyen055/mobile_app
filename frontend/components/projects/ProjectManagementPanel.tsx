import { useUiCopy } from "../../services/language.ts";
import {
  Pressable,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { idOf, roleLabels } from "../../domain/projectPolicy.ts";
import { archiveProject, trashProject, updateProject } from "../../services/api.ts";
import { styles as s } from "../../styles/projectManagement.ts";
import type { Project } from "../../types/api.ts";
import MemberDropdown from "../ui/MemberDropdown.tsx";

import { useProjectManagement } from "../../hooks/useProjectManagement.ts";
import { Action } from "./ManagementControls.tsx";
import ManagerAppointmentModal from "./ManagerAppointmentModal.tsx";
import ProjectMembersPanel from "./ProjectMembersPanel.tsx";
import { useDialog } from "../ui/DialogProvider.tsx";
type Props = {
  project: Project;
  currentUserId: string;
  section: "members" | "management";
  onChanged: () => Promise<unknown>;
  onOpenProject: (projectId: string) => void;
  onError: (error: string) => void;
  onDeleted?: () => void;
};

export default function ProjectManagementPanel({
  project,
  currentUserId,
  section,
  onChanged,
  onOpenProject,
  onError,
  onDeleted,
}: Props) {
  const uiCopy = useUiCopy();
  const { show: showDialog } = useDialog();
  const controller = useProjectManagement({ project, currentUserId, onChanged, onError });
  const {
    root,
    manager,
    setManager,
    busy,
    projectName,
    setProjectName,
    description,
    setDescription,
    restoreChildren,
    setRestoreChildren,
    rootMembers,
    writable,
    run,
    requestManagerAppointment,
  } = controller;

  if (section === "members") return <ProjectMembersPanel project={project} currentUserId={currentUserId} controller={controller} onChanged={onChanged} onLeft={onDeleted} />;
  const managerCandidate = rootMembers.find(
    (member) => member._id === manager,
  );
  return (
    <>
      <Text style={s.heading}>{uiCopy("Quản lý dự án")}</Text>
      <Text style={s.muted}>
        {uiCopy(roleLabels[project.myRole])} ·{" "}
        {project.archived ? uiCopy("Đã lưu trữ · chỉ xem") : uiCopy("Đang hoạt động")}
      </Text>
      {project.parentProject && (
        <Action
          title={uiCopy("Mở dự án tổng")}
          onPress={() => onOpenProject(project.rootProject)}
        />
      )}
      {project.permissions.manageProject && writable && (
        <View style={s.card}>
          <Text style={s.strong}>{uiCopy("Thông tin dự án")}</Text>
          <TextInput
            style={s.input}
            value={projectName}
            onChangeText={setProjectName}
            placeholder={uiCopy("Tên dự án")}
            placeholderTextColor="#64748b"
          />
          <TextInput
            style={s.input}
            value={description}
            onChangeText={setDescription}
            multiline
            placeholder={uiCopy("Mô tả")}
            placeholderTextColor="#64748b"
          />
          <Action
            title={uiCopy("Lưu thông tin")}
            disabled={busy || !projectName.trim()}
            onPress={() =>
              void run(() =>
                updateProject(project._id, { name: projectName.trim(), description, version: project.version }),
              )
            }
          />
        </View>
      )}
      {project.permissions.createChildren && writable && (
        <View style={s.card}>
          <Text style={s.heading}>{uiCopy("Liên kết giữa các dự án con")}</Text>
          <Text style={s.muted}>{uiCopy("Cho phép theo dõi công việc ở nhánh khác và nhận thông báo khi việc đó hoàn thành.")}</Text>
          <Switch accessibilityLabel={uiCopy("Cho phép liên kết giữa các dự án con")} value={!!project.allowCrossProjectLinks} disabled={busy}
            onValueChange={(allowCrossProjectLinks) => void run(() => updateProject(project._id, { allowCrossProjectLinks, version: project.version }))} />
        </View>
      )}
      {project.permissions.manageProject && writable && (
        <View style={s.card}>
          <Text style={s.heading}>{uiCopy("Duyệt công việc")}</Text>
          <Text style={s.muted}>{uiCopy("Yêu cầu nộp kết quả và duyệt trước khi đóng công việc.")}</Text>
          <Switch accessibilityLabel={uiCopy("Yêu cầu duyệt công việc")} value={!!project.reviewRequired} disabled={busy}
            onValueChange={(reviewRequired) => void run(() => updateProject(project._id, { reviewRequired, version: project.version }))} />
        </View>
      )}
      {project.permissions.appointManager &&
        project.parentProject &&
        writable && (
          <View style={s.card}>
            <Text style={s.heading}>{uiCopy("Chỉ định người phụ trách")}</Text>
            <Text style={s.muted}>{uiCopy("Chọn người từ dự án tổng. Người được chỉ định sẽ tham gia dự án con và có quyền quản lý công việc.")}
            </Text>
            <MemberDropdown
              users={rootMembers}
              value={manager}
              onChange={setManager}
              disabled={busy}
              loading={!root}
            />
            <Action
              title={uiCopy("Lưu người phụ trách")}
              disabled={busy || !managerCandidate || manager === idOf(project.manager)}
              onPress={() => {
                if (managerCandidate)
                  void requestManagerAppointment(project, managerCandidate);
              }}
            />
          </View>
        )}
      {project.permissions.manageProject && (
        <View style={s.card}>
          <Text style={s.heading}>
            {project.archived ? uiCopy("Khôi phục dự án") : uiCopy("Lưu trữ dự án")}
          </Text>
          <Text style={s.text}>
            {project.parentProject
              ? uiCopy("Dự án đã lưu trữ chỉ được xem.")
              : uiCopy("Lưu trữ dự án tổng sẽ lưu trữ toàn bộ dự án con. Khi khôi phục, bạn chọn có khôi phục các dự án con hay không.")}
          </Text>
          {project.archived &&
            !project.parentProject &&
            project.kind === "hierarchical" && (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: restoreChildren }}
                style={s.choice}
                onPress={() => setRestoreChildren(!restoreChildren)}
              >
                <Text style={s.text}>
                  {restoreChildren ? "☑" : "☐"} {uiCopy("Khôi phục cả các dự án con")}
                </Text>
              </Pressable>
            )}
          <Action
            title={project.archived ? uiCopy("Khôi phục") : uiCopy("Lưu trữ")}
            disabled={busy}
            onPress={() =>
              showDialog(
                project.archived ? uiCopy("Khôi phục dự án?") : uiCopy("Lưu trữ dự án?"),
                project.name,
                [
                  { text: uiCopy("Hủy") },
                  {
                    text: uiCopy("Xác nhận"),
                    onPress: () =>
                      void run(() =>
                        archiveProject(project._id, { archived: !project.archived, restoreChildren, version: project.version }),
                      ),
                  },
                ],
              )
            }
          />
        </View>
      )}
      {project.owner === currentUserId && onDeleted && (
        <View style={s.card}>
          <Text style={s.strong}>{uiCopy("Thùng rác")}</Text>
          <Text style={s.muted}>{uiCopy("Bạn có thể khôi phục dự án trong Thùng rác ở danh sách dự án.")}</Text>
          <Action title={uiCopy("Xóa dự án")} danger disabled={busy} onPress={() => showDialog(
            uiCopy("Đưa dự án vào Thùng rác?"),
            project.kind === "hierarchical" && !project.parentProject
              ? uiCopy("Dự án tổng và các dự án con sẽ được ẩn đến khi bạn khôi phục dự án tổng.")
              : project.name,
            [{ text: uiCopy("Hủy"), style: "cancel" }, { text: uiCopy("Xóa"), style: "destructive", onPress: () => void run(async () => {
              await trashProject(project);
              onDeleted();
            }, undefined, false) }],
          )} />
        </View>
      )}
      <ManagerAppointmentModal controller={controller} />
    </>
  );
}
