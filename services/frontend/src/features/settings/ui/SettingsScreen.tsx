"use client";

import { Flex } from "antd";
import { CalendarStatusSettings } from "./CalendarStatusSettings";
import { McpSettings } from "./McpSettings";
import "./settings.css";

export function SettingsScreen() {
  return (
    <Flex className="settings-sections" vertical gap="middle">
      <CalendarStatusSettings />
      <McpSettings />
    </Flex>
  );
}
