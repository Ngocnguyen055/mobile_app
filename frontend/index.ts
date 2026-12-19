import { registerRootComponent } from "expo";
import { createElement } from "react";
import { initialWindowMetrics, SafeAreaProvider } from "react-native-safe-area-context";
import App from "./App.tsx";
import ClassroomSetup from "./screens/ClassroomSetup.tsx";
import { needsSetup } from "./services/api/client.ts";

function Root() {
  const app = createElement(App);
  return createElement(SafeAreaProvider, { initialMetrics: initialWindowMetrics },
    needsSetup ? createElement(ClassroomSetup, { children: app }) : app);
}

registerRootComponent(Root);
