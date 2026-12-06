import { useLocalSearchParams } from "expo-router";
import ArcStrategyStageSummaryScreen from "../../../live/ArcStrategyStageSummaryScreen.tsx";

export default function ArcStrategyStageSummary() {
  const { id, stageId } = useLocalSearchParams<{ id: string; stageId: string }>();
  return <ArcStrategyStageSummaryScreen strategyId={id} stageId={stageId} />;
}
