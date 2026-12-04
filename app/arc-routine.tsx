import { useLocalSearchParams } from "expo-router";
import ArcRoutineFlowScreen from "../live/ArcRoutineFlowScreen.tsx";
import type { ArcRoutineTaskExpectation } from "../arc/arcRoutineFlow.ts";

export default function ArcRoutine() {
  const { taskIds, nextTaskId, preparedExpectations, bodyScanDurationMinutes, restDurationMinutes } = useLocalSearchParams<{
    taskIds?: string;
    nextTaskId?: string;
    /** ARC Routine task, Stage 5: a JSON-encoded ArcRoutineTaskExpectation[], set only when navigating here from the dedicated live/ArcRoutineHomeScreen.tsx after the trainee already edited expectations there. */
    preparedExpectations?: string;
    bodyScanDurationMinutes?: string;
    restDurationMinutes?: string;
  }>();
  let parsedPreparedExpectations: ArcRoutineTaskExpectation[] | null = null;
  if (preparedExpectations) {
    try {
      parsedPreparedExpectations = JSON.parse(preparedExpectations);
    } catch {
      parsedPreparedExpectations = null;
    }
  }
  return (
    <ArcRoutineFlowScreen
      taskIds={(taskIds ?? "").split(",").filter(Boolean)}
      nextTaskId={nextTaskId ?? null}
      preparedExpectations={parsedPreparedExpectations}
      bodyScanDurationMinutes={bodyScanDurationMinutes ? Number(bodyScanDurationMinutes) : null}
      restDurationMinutes={restDurationMinutes ? Number(restDurationMinutes) : null}
    />
  );
}
