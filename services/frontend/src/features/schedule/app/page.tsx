"use client";

import { Suspense } from "react";
import { ScheduleScreen } from "../ui/ScheduleScreen";

export default function SchedulePage() {
  return (
    <Suspense fallback={null}>
      <ScheduleScreen />
    </Suspense>
  );
}
