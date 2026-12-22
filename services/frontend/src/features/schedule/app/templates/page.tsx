"use client";

import { Suspense } from "react";
import { ScheduleTemplatesScreen } from "../../ui/ScheduleTemplatesScreen";

export default function ScheduleTemplatesPage() {
  return (
    <Suspense fallback={null}>
      <ScheduleTemplatesScreen />
    </Suspense>
  );
}
