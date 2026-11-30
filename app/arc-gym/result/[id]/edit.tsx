import { useLocalSearchParams } from "expo-router";
import ArcGymResultEditorScreen from "../../../../build/ArcGymResultEditorScreen.tsx";

export default function ArcGymResultEdit() {
  const { id, ownerTrackKind, ownerTrackId } = useLocalSearchParams<{ id: string; ownerTrackKind?: "emotion" | "motivation"; ownerTrackId?: string }>();
  return <ArcGymResultEditorScreen id={id} ownerTrackKind={ownerTrackKind ?? null} ownerTrackId={ownerTrackId ?? null} />;
}
