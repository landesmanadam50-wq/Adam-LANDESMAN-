import { useLocalSearchParams } from "expo-router";
import ArcStrategyDiagramScreen from "../../../live/ArcStrategyDiagramScreen.tsx";

export default function ArcStrategyDiagram() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ArcStrategyDiagramScreen strategyId={id} />;
}
