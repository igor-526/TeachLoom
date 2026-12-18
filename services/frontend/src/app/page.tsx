"use client";

import { Empty } from "antd";

export default function HomePage() {
  return (
    <div
      data-testid="home-empty"
      style={{
        flex: 1,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Empty description="Раздел в разработке" />
    </div>
  );
}
