"use client";

import { Suspense } from "react";
import { ProjectsScreen } from "../ui/ProjectsScreen";

export default function ProjectsPage() {
  return (
    <Suspense fallback={null}>
      <ProjectsScreen />
    </Suspense>
  );
}
