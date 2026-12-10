import { useEffect } from "react";
import { useLocalSearchParams } from "expo-router";
import ActNowFlowScreen from "../live/ActNowFlowScreen.tsx";
import { clearNeedArcPreTaskAlert } from "../data/needArcPreTaskNotification.ts";

export default function ActNow() {
  const { taskId, returnTo, arcFocusPracticeId, enjoyActionText, needArcAlertClear, mode } = useLocalSearchParams<{
    taskId?: string;
    returnTo?: "arc_focus" | "arc_behaviour";
    arcFocusPracticeId?: string;
    enjoyActionText?: string;
    /** Need ARC: Adaptive Habit Preparation & Task Support task: set only by the floating overlay's own dedicated pre-task-alert row (OverlayService.kt's openNeedArcAlert) -- clears the persisted alert state and cancels the backup notification once, so the alert never reappears for this task occurrence. Absent from every other entry point, which behave completely unchanged. */
    needArcAlertClear?: string;
    /** MethodUnify task, Stage 17: lets a standalone entry point (Home's own ARC Urge button) open this route in a non-default mode -- "arc_urge_capability", never tied to a task. Absent (the default) behaves exactly as before this stage: ActNowFlowScreen's own "task" default. */
    mode?: "task" | "feel" | "arc_urge_capability" | "arc_urge_acceptance";
  }>();

  useEffect(() => {
    if (needArcAlertClear) void clearNeedArcPreTaskAlert();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per mount; a stable route param.
  }, []);

  return (
    <ActNowFlowScreen taskId={taskId ?? null} mode={mode} returnTo={returnTo ?? null} arcFocusPracticeId={arcFocusPracticeId ?? null} enjoyActionText={enjoyActionText ?? null} />
  );
}
