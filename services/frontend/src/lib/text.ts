export type TruncatedTextResult = {
  text: string;
  truncated: boolean;
};

export function truncateText(text: string, max: number): TruncatedTextResult {
  if (max <= 0) {
    return { text: "", truncated: text.length > 0 };
  }
  if (text.length <= max) {
    return { text, truncated: false };
  }
  if (max <= 3) {
    return { text: ".".repeat(max), truncated: true };
  }
  return { text: `${text.slice(0, max - 3)}...`, truncated: true };
}
