import { useEffect } from "react";
import { router, useLocalSearchParams } from "expo-router";

/**
 * app/tasks/[id]/arc-behaviour.tsx (route /tasks/[id]/arc-behaviour)
 *
 * ARC Behaviour was removed from the app; its momentum rating now lives
 * on the separate "⚡ מומנטום" button on each task row (route
 * /tasks/[id]/momentum). This route is kept only so an old deep link or
 * notification still lands somewhere sensible: the task itself.
 */
export default function TaskArcBehaviourRedirect() {
  const { id } = useLocalSearchParams<{ id: string }>();
  useEffect(() => {
    router.replace({ pathname: "/tasks/[id]", params: { id } });
  }, [id]);
  return null;
}
