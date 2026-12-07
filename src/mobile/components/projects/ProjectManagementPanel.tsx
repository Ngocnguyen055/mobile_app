import {
  Alert,
  Pressable,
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

  if (section === "members") return <ProjectMembersPanel project={project} currentUserId={currentUserId} controller={controller} />;
  const managerCandidate = rootMembers.find(
    (member) => member._id === manager,
  );
  return (
    <>
      <Text style={s.heading}>Quản lý dự án</Text>
      <Text style={s.muted}>
        {roleLabels[project.myRole]} ·{" "}
        {project.archived ? "Đã lưu trữ · chỉ xem" : "Đang hoạt động"}
      </Text>
      {project.parentProject && (
        <Action
          title="Mở dự án tổng"
          onPress={() => onOpenProject(project.rootProject)}
        />
      )}
      {project.permissions.manageProject && writable && (
        <View style={s.card}>
          <Text style={s.strong}>Thông tin dự án</Text>
          <TextInput
            style={s.input}
            value={projectName}
            onChangeText={setProjectName}
            placeholder="Tên dự án"
            placeholderTextColor="#64748b"
          />
          <TextInput
            style={s.input}
            value={description}
            onChangeText={setDescription}
            multiline
            placeholder="Mô tả"
            placeholderTextColor="#64748b"
          />
          <Action
            title="Lưu thông tin"
            disabled={busy || !projectName.trim()}
            onPress={() =>
              void run(() =>
                updateProject(project._id, { name: projectName.trim(), description, version: project.version }),
              )
            }
          />
        </View>
      )}
      {project.permissions.appointManager &&
        project.parentProject &&
        writable && (
          <View style={s.card}>
            <Text style={s.heading}>Bổ nhiệm / thay Trưởng phòng</Text>
            <Text style={s.muted}>
              Thay người quản lý cũng hủy vai trò Trưởng phòng của người cũ.
              Chọn một người đã tham gia dự án con hoặc Giám đốc kiêm nhiệm.
            </Text>
            <MemberDropdown
              users={controller.members}
              value={manager}
              onChange={setManager}
              disabled={busy}
              loading={!root}
            />
            <Action
              title="Lưu Trưởng phòng"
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
            {project.archived ? "Khôi phục dự án" : "Lưu trữ dự án"}
          </Text>
          <Text style={s.text}>
            {project.parentProject
              ? "Dự án đã lưu trữ chỉ được xem."
              : "Lưu trữ dự án tổng sẽ lưu trữ toàn bộ dự án con. Khi khôi phục, bạn chọn có khôi phục các dự án con hay không."}
          </Text>
          {project.archived &&
            !project.parentProject &&
            project.kind === "hierarchical" && (
              <Pressable
                style={s.choice}
                onPress={() => setRestoreChildren(!restoreChildren)}
              >
                <Text style={s.text}>
                  {restoreChildren ? "☑" : "☐"} Khôi phục cả các dự án con
                </Text>
              </Pressable>
            )}
          <Action
            title={project.archived ? "Khôi phục" : "Lưu trữ"}
            disabled={busy}
            onPress={() =>
              Alert.alert(
                project.archived ? "Khôi phục dự án?" : "Lưu trữ dự án?",
                project.name,
                [
                  { text: "Hủy" },
                  {
                    text: "Xác nhận",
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
          <Text style={s.strong}>Thùng rác</Text>
          <Text style={s.muted}>Bạn có thể khôi phục dự án trong Thùng rác ở danh sách dự án.</Text>
          <Action title="Xóa dự án" danger disabled={busy} onPress={() => Alert.alert(
            "Đưa dự án vào Thùng rác?",
            project.kind === "hierarchical" && !project.parentProject
              ? "Dự án tổng và các dự án con sẽ được ẩn đến khi bạn khôi phục dự án tổng."
              : project.name,
            [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => void run(async () => {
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
