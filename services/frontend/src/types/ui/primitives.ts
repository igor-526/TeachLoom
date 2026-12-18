import type { ButtonProps } from "antd";
import type { ReactNode } from "react";
import type { SortState } from "./sort";

export type IconButtonProps = Omit<ButtonProps, "children" | "icon" | "title"> & {
  tooltip: string;
  icon: ReactNode;
};

export type LogicalBadgeProps = {
  active: boolean;
  children: ReactNode;
};

export type NumericBadgeProps = {
  count: number;
  children: ReactNode;
};

export type SortIndicatorProps = {
  state: SortState;
  onCycle?: () => void;
  ariaLabel?: string;
};

export type TableViewLayoutProps = {
  toolbar?: ReactNode;
  children: ReactNode;
  className?: string;
};
