import { useEffect } from "react";
import { useLocalSearchParams } from "expo-router";
import ActNowFlowScreen from "../live/ActNowFlowScreen.tsx";
import { clearNeedArcPreTaskAlert } from "../data/needArcPreTaskNotification.ts";

export default function ActNow() {
  const { taskId, returnTo, arcFocusPracticeId, enjoyActionText, needArcAlertClear } = useLocalSearchParams<{
    taskId?: string;
    returnTo?: "arc_focus" | "arc_behaviour";
    arcFocusPracticeId?: string;
    enjoyActionText?: string;
    /** Need ARC: Adaptive Habit Preparation & Task Support task: set only by the floating overlay's own dedicated pre-task-alert row (OverlayService.kt's openNeedArcAlert) -- clears the persisted alert state and cancels the backup notification once, so the alert never reappears for this task occurrence. Absent from every other entry point, which behave completely unchanged. */
    needArcAlertClear?: string;
  }>();

  useEffect(() => {
    if (needArcAlertClear) void clearNeedArcPreTaskAlert();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per mount; a stable route param.
  }, []);

  return (
    <ActNowFlowScreen taskId={taskId ?? null} returnTo={returnTo ?? null} arcFocusPracticeId={arcFocusPracticeId ?? null} enjoyActionText={enjoyActionText ?? null} />
  );
}
