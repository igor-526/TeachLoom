"use client";

import { Typography } from "antd";
import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { formatDateTime } from "@/lib/date";
import type {
  AccessSessionDto,
  AccessSessionsPeriod,
  ProjectAccessSessionsDto,
} from "@/types/api/accessSession";
import {
  formatSessionDuration,
  toGanttBars,
  type GanttBar,
} from "../services/accessSessions";

const ROW_HEIGHT = 44;
const AXIS_HEIGHT = 48;
const LABEL_WIDTH = 200;
const BAR_SIZE = 18;
const BAR_COLORS = ["#1677ff", "#13c2c2", "#722ed1", "#fa8c16", "#52c41a", "#eb2f96"];

type AccessSessionsChartProps = {
  rows: ProjectAccessSessionsDto[];
  period: AccessSessionsPeriod;
  /** Фиксированная ширина: в jsdom у ResponsiveContainer нулевой размер, и диаграмма не рисуется. */
  width?: number;
};

function formatTick(value: number): string {
  return formatDateTime(new Date(value).toISOString());
}

function formatSessionIp(session: AccessSessionDto): string {
  const { first_ip: firstIp, last_ip: lastIp } = session;
  if (firstIp && lastIp && firstIp !== lastIp) {
    return `${firstIp} → ${lastIp}`;
  }
  return lastIp ?? firstIp ?? "—";
}

export function AccessSessionTooltip({ bar }: { bar: GanttBar | undefined }) {
  if (!bar) {
    return null;
  }
  const { session } = bar;
  return (
    <div
      data-testid="access-session-tooltip"
      style={{
        background: "#fff",
        border: "1px solid #d9d9d9",
        borderRadius: 8,
        boxShadow: "0 6px 16px rgba(0, 0, 0, 0.08)",
        padding: "8px 12px",
        maxWidth: 360,
      }}
    >
      <Typography.Text strong>{bar.rowLabel}</Typography.Text>
      <div>Начало: {formatDateTime(session.started_at)}</div>
      <div>Конец: {formatDateTime(session.last_seen_at)}</div>
      <div>Длительность: {formatSessionDuration(session.duration_seconds)}</div>
      <div>IP: {formatSessionIp(session)}</div>
      <div style={{ wordBreak: "break-word" }}>
        User-Agent: {session.user_agent ?? "—"}
      </div>
    </div>
  );
}

function renderTooltip({ active, payload }: TooltipContentProps) {
  if (!active) {
    return null;
  }
  return <AccessSessionTooltip bar={payload?.[0]?.payload as GanttBar | undefined} />;
}

export function AccessSessionsChart({ rows, period, width }: AccessSessionsChartProps) {
  const bars = useMemo(() => toGanttBars(rows, period), [rows, period]);
  const labels = useMemo(
    () => new Map(bars.map((bar) => [bar.rowKey, bar.rowLabel])),
    [bars],
  );
  const rowIndex = useMemo(
    () => new Map(rows.map((row, index) => [row.access_id, index])),
    [rows],
  );
  const height = rows.length * ROW_HEIGHT + AXIS_HEIGHT;

  const chart = (
    <BarChart
      layout="vertical"
      data={bars}
      width={width}
      height={height}
      margin={{ top: 8, right: 24, bottom: 8, left: 8 }}
    >
      <CartesianGrid horizontal={false} strokeDasharray="3 3" />
      <XAxis
        type="number"
        domain={[period.from.getTime(), period.to.getTime()]}
        allowDataOverflow
        tickFormatter={formatTick}
        minTickGap={24}
      />
      {/* Ключ строки — UUID ссылки: одноимённые ссылки не сливаются, а сессии одной ссылки делят строку. */}
      <YAxis
        type="category"
        dataKey="rowKey"
        allowDuplicatedCategory={false}
        tickFormatter={(key: string) => labels.get(key) ?? ""}
        width={LABEL_WIDTH}
      />
      <Tooltip shared={false} cursor={false} content={renderTooltip} isAnimationActive={false} />
      <Bar dataKey="range" barSize={BAR_SIZE} isAnimationActive={false}>
        {bars.map((bar) => (
          <Cell
            key={bar.key}
            fill={BAR_COLORS[(rowIndex.get(bar.rowKey) ?? 0) % BAR_COLORS.length]}
          />
        ))}
      </Bar>
    </BarChart>
  );

  return (
    <div data-testid="access-sessions-chart">
      {width !== undefined ? (
        chart
      ) : (
        <ResponsiveContainer width="100%" height={height}>
          {chart}
        </ResponsiveContainer>
      )}
    </div>
  );
}
