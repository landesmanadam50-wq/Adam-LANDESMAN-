import ActNowFlowScreen from "../live/ActNowFlowScreen.tsx";

/**
 * app/arc-feel.tsx
 *
 * ARC Feel task, Stage 3: a dedicated, param-less route for ARC Feel --
 * reuses the exact same screen Need ARC does (mode = "feel"
 * instead of the default "task"), with none of act-now.tsx's own
 * task-scoping route params, since ARC Feel is never tied to any
 * task. Reachable via archi://arc-feel through Expo Router's own
 * scheme-level linking, same mechanism the floating overlay already
 * uses for archi://act-now and archi://arc-addiction.
 */
export default function ArcFeel() {
  return <ActNowFlowScreen mode="feel" />;
}
