import React from "react";
import { Linking } from "react-native";

import FlexibleDayFloatingView from "./FlexibleDayFloatingView.tsx";
import { closeFlexibleDayFloatingActivity } from "../../data/floatingTimerOverlay.ts";

/**
 * Floating Overlay Restructure task: the REAL "FlexibleDayFloatingRoot"
 * AppRegistry root (registered in the project's own index.js).
 * Originally mounted inside OverlayService's own window via
 * ReactHost.createSurface; after safety rollback #2 (a trainee-
 * reproduced cube freeze + phone-wide input glitch, tied to that
 * embedding and not diagnosable further without real-device logs this
 * environment has no access to), FlexibleDayFloatingActivity.kt now
 * hosts this SAME component as a real, Dialog-themed Activity instead
 * -- the component itself needed no change beyond its own "כווץ"
 * handler below. This root's only job is to translate
 * FlexibleDayFloatingView's two host-agnostic callback props into the
 * two things this screen (no expo-router navigator of its own, no
 * access to a JS-side `router`) actually has available: the
 * FloatingTimerOverlay native module's own bridge
 * (finishFlexibleDayFloatingActivity(), the one way back to whatever
 * app/screen was underneath), and the SAME archi:// deep-link scheme
 * every other overlay button already uses (`Linking.openURL`), which
 * the real app resolves exactly as if it were tapped from any other
 * native button.
 */
export default function FlexibleDayFloatingRoot() {
  function handleCollapse() {
    void closeFlexibleDayFloatingActivity();
  }

  function handleRequestAppScreen(path: string, params?: Record<string, string>) {
    void Linking.openURL(buildArchiDeepLink(path, params)).catch(() => {
      // Best-effort -- nothing else this side can do if the OS can't resolve the deep link.
    });
    handleCollapse();
  }

  return <FlexibleDayFloatingView onCollapse={handleCollapse} onRequestAppScreen={handleRequestAppScreen} />;
}

/**
 * Resolves an expo-router style path (e.g. "/tasks/[id]/edit" with
 * params `{id: "new", isTodoItem: "1"}`) into an `archi://` deep link
 * ("archi://tasks/new/edit?isTodoItem=1") -- substituting each
 * "[name]" dynamic segment with its own param (consumed, never also
 * repeated in the query string), and putting every remaining param in
 * the query string. Exported for its own direct unit test.
 */
export function buildArchiDeepLink(path: string, params: Record<string, string> = {}): string {
  const remaining = { ...params };
  const resolvedPath = path
    .replace(/^\/+/, "")
    .split("/")
    .map((segment) => {
      const match = segment.match(/^\[(.+)\]$/);
      if (!match) return segment;
      const paramName = match[1];
      const value = remaining[paramName] ?? "";
      delete remaining[paramName];
      return encodeURIComponent(value);
    })
    .join("/");
  const query = Object.entries(remaining)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&");
  return `archi://${resolvedPath}${query ? `?${query}` : ""}`;
}
