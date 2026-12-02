import { useLocalSearchParams } from "expo-router";
import ActNowBlockScreen from "../live/ActNowBlockScreen.tsx";

export default function ActNowBlock() {
  const { taskId } = useLocalSearchParams<{ taskId: string }>();
  return <ActNowBlockScreen taskId={taskId} />;
}
