import { useLocalSearchParams } from "expo-router";
import ActNowFlowScreen from "../live/ActNowFlowScreen.tsx";

/**
 * app/arc-feel.tsx
 *
 * ARC Feel task, Stage 3: a dedicated route for ARC Feel -- reuses the
 * exact same screen Need ARC does (mode = "feel" instead of the
 * default "task"), with none of act-now.tsx's own task-scoping route
 * params, since ARC Feel is never tied to any task. Reachable via
 * archi://arc-feel through Expo Router's own scheme-level linking,
 * same mechanism the floating overlay already uses for archi://act-now
 * and archi://arc-addiction.
 *
 * Automatic Preference Learning task: `supportiveActionCommand` is the
 * ONE new param this route ever reads -- set only by a tap on the
 * floating overlay's own interactive supportive-action row
 * (archi://arc-feel?supportiveActionCommand=pause|resume|finish). It
 * is not a task-scoping param (it never ties ARC Feel to a task), so
 * it doesn't change this route's own "param-less for task scoping"
 * character.
 */
export default function ArcFeel() {
  const { supportiveActionCommand } = useLocalSearchParams<{ supportiveActionCommand?: "pause" | "resume" | "finish" }>();
  return <ActNowFlowScreen mode="feel" supportiveActionCommand={supportiveActionCommand ?? null} />;
}
