import { useLocalSearchParams } from "expo-router";
import ArcBehaviourLiveScreen from "../../../live/ArcBehaviourLiveScreen.tsx";

export default function TaskArcBehaviour() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ArcBehaviourLiveScreen taskId={id} />;
}
