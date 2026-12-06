import { useLocalSearchParams } from "expo-router";
import ArcStrategyEditScreen from "../../../live/ArcStrategyEditScreen.tsx";

export default function ArcStrategyEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ArcStrategyEditScreen id={id} />;
}
