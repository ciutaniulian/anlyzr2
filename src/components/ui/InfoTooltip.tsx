import { Tooltip, type TooltipProps } from "./Tooltip";

export interface InfoTooltipProps {
  content: string;
  title?: string;
  size?: number;
}

export function InfoTooltip({ content, title, size = 14 }: InfoTooltipProps) {
  return <Tooltip title={title} content={content} size={size} icon="info" />;
}

