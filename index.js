import { AppRegistry } from "react-native";

// Custom entry file (replaces the default "expo-router/entry" main),
// needed so a SECOND AppRegistry root can be registered alongside the
// app's normal expo-router root -- the Floating Overlay Restructure
// task's native spike uses this second root to mount real React Native
// content (FlexibleDayFloatingRoot) directly inside the floating
// overlay's own WindowManager window, via ReactHost.createSurface,
// sharing this SAME JS instance rather than starting a second one.
// Importing "expo-router/entry" here for its side effects still
// registers "main" exactly as Expo's own default entry does -- the
// app's normal navigation/behavior is completely unchanged.
import "expo-router/entry";
import FlexibleDayFloatingRoot from "./live/components/FlexibleDayFloatingRoot.tsx";

AppRegistry.registerComponent("FlexibleDayFloatingRoot", () => FlexibleDayFloatingRoot);
