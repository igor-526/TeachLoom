import { describe, expect, it } from "vitest";
import { truncateText } from "./text";

describe("truncateText", () => {
  it("не изменяет текст в пределах лимита", () => {
    expect(truncateText("abc", 3)).toEqual({ text: "abc", truncated: false });
    expect(truncateText("a".repeat(50), 50)).toEqual({
      text: "a".repeat(50),
      truncated: false,
    });
    expect(truncateText("", 10)).toEqual({ text: "", truncated: false });
  });

  it("обрезает текст при max > 3 с итоговой длиной ровно max", () => {
    const result = truncateText("a".repeat(51), 50);
    expect(result.truncated).toBe(true);
    expect(result.text.length).toBe(50);
    expect(result.text).toBe(`${"a".repeat(47)}...`);

    const descResult = truncateText("b".repeat(95), 90);
    expect(descResult.truncated).toBe(true);
    expect(descResult.text.length).toBe(90);
    expect(descResult.text).toBe(`${"b".repeat(87)}...`);
  });

  it("корректно обрабатывает крайние значения max <= 3 и max <= 0", () => {
    expect(truncateText("hello", 3)).toEqual({ text: "...", truncated: true });
    expect(truncateText("hello", 2)).toEqual({ text: "..", truncated: true });
    expect(truncateText("hello", 1)).toEqual({ text: ".", truncated: true });
    expect(truncateText("hello", 0)).toEqual({ text: "", truncated: true });
    expect(truncateText("hello", -5)).toEqual({ text: "", truncated: true });
    expect(truncateText("", 0)).toEqual({ text: "", truncated: false });
  });
});
