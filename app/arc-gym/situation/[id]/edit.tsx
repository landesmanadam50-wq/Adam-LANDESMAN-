import { useLocalSearchParams } from "expo-router";
import ArcGymSituationEditorScreen from "../../../../build/ArcGymSituationEditorScreen.tsx";

export default function ArcGymSituationEdit() {
  const { id, behaviorId, manifestId, ownerTrackKind, ownerTrackId } = useLocalSearchParams<{
    id: string;
    behaviorId?: string;
    manifestId?: string;
    ownerTrackKind?: "emotion" | "motivation";
    ownerTrackId?: string;
  }>();
  return (
    <ArcGymSituationEditorScreen
      id={id}
      behaviorId={behaviorId ?? null}
      manifestId={manifestId ?? null}
      ownerTrackKind={ownerTrackKind ?? null}
      ownerTrackId={ownerTrackId ?? null}
    />
  );
}
