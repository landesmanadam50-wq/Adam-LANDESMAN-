import { useLocalSearchParams } from "expo-router";
import TaskMomentumScreen from "../../../live/TaskMomentumScreen.tsx";

export default function TaskMomentum() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TaskMomentumScreen taskId={id} />;
}
