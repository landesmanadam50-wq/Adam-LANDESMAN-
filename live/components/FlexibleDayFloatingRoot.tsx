import React from "react";
import { StyleSheet, Text, View } from "react-native";

/**
 * Floating Overlay Restructure task, Stage 1 (native spike): the
 * placeholder rendered by the SECOND AppRegistry root (registered in
 * the project's own index.js) that OverlayService.kt mounts inside the
 * floating overlay's own window via ReactHost.createSurface -- proving
 * real React Native content can live inside that native window at all,
 * sharing the app's already-running JS instance. Later stages replace
 * this placeholder with the real FlexibleDayFloatingView (Stage 3/4);
 * nothing here is meant to survive past the spike.
 */
export default function FlexibleDayFloatingRoot() {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>היום הגמיש (בבנייה)</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 18,
  },
  text: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1a1a1a",
    textAlign: "center",
  },
});
