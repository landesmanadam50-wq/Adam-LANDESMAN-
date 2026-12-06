import { useLocalSearchParams } from "expo-router";
import ArcStrategyCalendarScreen from "../../live/ArcStrategyCalendarScreen.tsx";

export default function ArcStrategyCalendar() {
  const { strategyId, date } = useLocalSearchParams<{ strategyId?: string; date?: string }>();
  return <ArcStrategyCalendarScreen initialStrategyId={strategyId ?? null} initialFocusDate={date ?? null} />;
}
