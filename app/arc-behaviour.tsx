import { useEffect } from "react";
import { router } from "expo-router";

/**
 * app/arc-behaviour.tsx (route /arc-behaviour)
 *
 * Need ARC: Adaptive Habit Preparation & Task Support task: the
 * standalone (task-less) ARC Behaviour entry point is retired along
 * with the manual exercise builder it existed to drive -- a task-less
 * practice is already exactly what the Home screen's own "feeling"
 * button (live/components/HomeCubes.tsx) already provides by pushing
 * `/act-now` with no params. This route redirects there rather than
 * being deleted outright, so any existing deep link/notification still
 * pointing at `/arc-behaviour` keeps working.
 */
export default function StandaloneArcBehaviour() {
  useEffect(() => {
    router.replace("/act-now");
  }, []);
  return null;
}
