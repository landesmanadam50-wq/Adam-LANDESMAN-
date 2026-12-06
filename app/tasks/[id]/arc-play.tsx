import { useLocalSearchParams } from "expo-router";
import ArcPlayGameScreen from "../../../live/ArcPlayGameScreen.tsx";

export default function TaskArcPlay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ArcPlayGameScreen taskId={id} />;
}
