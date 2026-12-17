import { useUiCopy } from "../../services/language.ts";
import type { ReactNode } from "react";
import DialogCard from "../ui/DialogCard.tsx";

type Props = {
  title: string;
  subtitle?: string;
  confirmLabel: string;
  busy?: boolean;
  destructive?: boolean;
  children?: ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
};

export default function ProjectConfirmationDialog({
  title,
  subtitle,
  confirmLabel,
  busy = false,
  destructive = false,
  children,
  onCancel,
  onConfirm,
}: Props) {
  const uiCopy = useUiCopy();
  return (
    <DialogCard title={title} message={subtitle} busy={busy} actions={[
      { text: uiCopy("Hủy"), style: "cancel", onPress: onCancel },
      { text: confirmLabel, style: destructive ? "destructive" : "default", onPress: onConfirm },
    ]}>
      {children}
    </DialogCard>
  );
}
