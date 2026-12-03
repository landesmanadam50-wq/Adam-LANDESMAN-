import { useLocalSearchParams } from "expo-router";
import GreatPathFeelingAndBodyLanguageScreen from "../live/GreatPathFeelingAndBodyLanguageScreen.tsx";

export default function GreatPathChoice() {
  const { origin, arcFocusPracticeId, taskId } = useLocalSearchParams<{ origin: "arc_focus" | "arc_behaviour"; arcFocusPracticeId?: string; taskId?: string }>();
  return <GreatPathFeelingAndBodyLanguageScreen origin={origin} arcFocusPracticeId={arcFocusPracticeId} taskId={taskId} />;
}
