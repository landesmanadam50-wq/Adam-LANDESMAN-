import { useLocalSearchParams } from "expo-router";
import NextTaskPickerScreen from "../live/NextTaskPickerScreen.tsx";

export default function NextTaskPicker() {
  const { excludeTaskId } = useLocalSearchParams<{ excludeTaskId?: string }>();
  return <NextTaskPickerScreen excludeTaskId={excludeTaskId ?? null} />;
}
