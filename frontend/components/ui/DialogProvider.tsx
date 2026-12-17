import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { Keyboard, Modal, Pressable, StyleSheet, View, type ModalProps } from "react-native";

import { uiCopy } from "../../services/language.ts";
import { colors } from "../../styles/theme.ts";
import DialogCard, { type DialogAction, type DialogTone } from "./DialogCard.tsx";
import ActionSheet from "./ActionSheet.tsx";
import type { IconName } from "./Icon.tsx";

type DialogOptions = { cancelable?: boolean; tone?: DialogTone; icon?: IconName; presentation?: "sheet" };
type DialogRequest = {
  title: string;
  message?: string;
  actions: readonly DialogAction[];
  options: DialogOptions;
};

type DialogCommands = {
  show: (title: string, message?: string, actions?: readonly DialogAction[], options?: DialogOptions) => void;
  clear: () => void;
  dismissOnBack: () => boolean;
  dismiss: (request: DialogRequest, action?: DialogAction) => void;
  register: (id: symbol) => () => void;
};

const Commands = createContext<DialogCommands | null>(null);
const Presentation = createContext<{ dialog: DialogRequest | null; activeHost?: symbol }>({ dialog: null });

export function useDialog() {
  const commands = useContext(Commands);
  if (!commands) throw new Error("DialogProvider is required");
  return commands;
}

export default function DialogProvider({ children }: PropsWithChildren) {
  const queue = useRef<DialogRequest[]>([]);
  const [dialog, setDialog] = useState<DialogRequest | null>(null);
  const [hosts, setHosts] = useState<symbol[]>([]);

  const show: DialogCommands["show"] = useCallback((title, message, actions, options = {}) => {
    const request = { title, message, actions: actions?.length ? actions : [{ text: uiCopy("Đóng") }], options };
    queue.current.push(request);
    if (queue.current.length === 1) {
      Keyboard.dismiss();
      setDialog(request);
    }
  }, []);
  const dismiss: DialogCommands["dismiss"] = useCallback((request, action) => {
    if (queue.current[0] !== request) return;
    queue.current.shift();
    setDialog(queue.current[0] ?? null);
    action?.onPress?.();
  }, []);
  const dismissOnBack = useCallback(() => {
    const request = queue.current[0];
    if (!request) return false;
    dismiss(request, request.actions.find(({ style }) => style === "cancel"));
    return true;
  }, [dismiss]);
  const clear = useCallback(() => {
    queue.current = [];
    setDialog(null);
  }, []);
  const register: DialogCommands["register"] = useCallback((id) => {
    setHosts((current) => [...current, id]);
    return () => setHosts((current) => current.filter((host) => host !== id));
  }, []);
  const commands = useMemo(() => ({ show, dismiss, dismissOnBack, clear, register }), [show, dismiss, dismissOnBack, clear, register]);

  return (
    <Commands.Provider value={commands}>
      <Presentation.Provider value={{ dialog, activeHost: hosts.at(-1) }}>
        <DialogLayer>{children}</DialogLayer>
      </Presentation.Provider>
    </Commands.Provider>
  );
}

// Keep alerts in the same native window as the active sheet or full-screen modal.
export function DialogModal({ visible = true, onRequestClose, children, ...props }: ModalProps) {
  const [id] = useState(() => Symbol());
  const { register, dismissOnBack } = useDialog();
  const { activeHost } = useContext(Presentation);
  useLayoutEffect(() => visible ? register(id) : undefined, [id, register, visible]);

  return (
    <Modal
      {...props}
      visible={visible}
      onRequestClose={(event) => {
        if (activeHost === id && dismissOnBack()) return;
        onRequestClose?.(event);
      }}
    >
      <DialogLayer id={id}>{children}</DialogLayer>
    </Modal>
  );
}

function DialogLayer({ children, id }: PropsWithChildren<{ id?: symbol }>) {
  const { dialog, activeHost } = useContext(Presentation);
  const { dismiss, dismissOnBack } = useDialog();
  const request = activeHost === id ? dialog : null;
  const tone = request?.options.tone ?? (request?.actions.some(({ style }) => style === "destructive") ? "danger" : "info");
  const sheet = request?.options.presentation === "sheet";

  const overlay = request && (
    <View style={[s.overlay, sheet && s.sheetOverlay]} accessibilityViewIsModal>
      {(sheet || request.options.cancelable) && (
        <Pressable
          style={StyleSheet.absoluteFill}
          importantForAccessibility="no"
          accessibilityElementsHidden
          onPress={dismissOnBack}
        />
      )}
      {sheet ? <ActionSheet title={request.title} message={request.message} actions={request.actions}
        onAction={(action) => dismiss(request, action)} onClose={dismissOnBack} /> : <DialogCard
        title={request.title}
        message={request.message}
        icon={request.options.icon}
        tone={tone}
        actions={request.actions}
        onAction={(action) => dismiss(request, action)}
      />}
    </View>
  );

  if (!id) {
    return (
      <>
        {children}
        <Modal visible={!!request} transparent animationType="fade" onRequestClose={dismissOnBack}>
          {overlay}
        </Modal>
      </>
    );
  }
  return (
    <View style={s.frame}>
      <View
        style={s.frame}
        pointerEvents={request ? "none" : "auto"}
        accessibilityElementsHidden={!!request}
        importantForAccessibility={request ? "no-hide-descendants" : "auto"}
      >
        {children}
      </View>
      {overlay}
    </View>
  );
}

const s = StyleSheet.create({
  frame: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.overlay,
    paddingHorizontal: 22,
    paddingVertical: 24,
  },
  sheetOverlay: { justifyContent: "flex-end", paddingHorizontal: 0, paddingVertical: 0 },
});
