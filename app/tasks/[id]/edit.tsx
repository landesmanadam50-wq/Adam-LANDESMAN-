import { useLocalSearchParams } from "expo-router";
import TaskEditorScreen from "../../../build/TaskEditorScreen.tsx";

export default function TaskEdit() {
  const {
    id,
    occurrenceDate,
    scheduledDate,
    title,
    arcGymGoalId,
    isTodoItem,
    todoPinnedAfterTaskId,
    arcStrategyTodoItemId,
    description,
    expectedDurationMinutes,
    todoUrgency,
    todoImportance,
    forcedTaskIdentityId,
    lockRecurrenceToOnce,
  } = useLocalSearchParams<{
    id: string;
    occurrenceDate?: string;
    scheduledDate?: string;
    title?: string;
    arcGymGoalId?: string;
    isTodoItem?: string;
    todoPinnedAfterTaskId?: string;
    arcStrategyTodoItemId?: string;
    description?: string;
    expectedDurationMinutes?: string;
    todoUrgency?: string;
    todoImportance?: string;
    forcedTaskIdentityId?: string;
    lockRecurrenceToOnce?: string;
  }>();
  return (
    <TaskEditorScreen id={id}
      occurrenceDate={occurrenceDate ?? null}
      initialScheduledDate={scheduledDate ?? null}
      initialTitle={title ?? null}
      initialArcGymGoalId={arcGymGoalId ?? null}
      initialIsTodoItem={isTodoItem === "1"}
      initialTodoPinnedAfterTaskId={todoPinnedAfterTaskId ?? null}
      initialArcStrategyTodoItemId={arcStrategyTodoItemId ?? null}
      initialDescription={description ?? null}
      initialExpectedDurationMinutes={expectedDurationMinutes ? Number(expectedDurationMinutes) : null}
      initialTodoUrgency={todoUrgency ? Number(todoUrgency) : null}
      initialTodoImportance={todoImportance ? Number(todoImportance) : null}
      forcedTaskIdentityId={forcedTaskIdentityId ?? null}
      lockRecurrenceToOnce={lockRecurrenceToOnce === "1"}
    />
  );
}
