import { afterEach, describe, expect, it, vi } from "vitest";
import {
  notificationKindForStatus,
  notifyApiError,
  setApiNotifier,
} from "./notifications";

describe("notification bridge", () => {
  afterEach(() => {
    setApiNotifier(null);
  });

  it("маппит 400 и 500 в error, 404 в warning", () => {
    expect(notificationKindForStatus(400)).toBe("error");
    expect(notificationKindForStatus(500)).toBe("error");
    expect(notificationKindForStatus(404)).toBe("warning");
  });

  it("вызывает error для 400/500 и warning для 404", () => {
    const error = vi.fn();
    const warning = vi.fn();
    setApiNotifier({ error, warning });

    notifyApiError(400, "bad");
    notifyApiError(500, "fail");
    notifyApiError(404, "missing");

    expect(error).toHaveBeenCalledWith("bad");
    expect(error).toHaveBeenCalledWith("fail");
    expect(warning).toHaveBeenCalledWith("missing");
    expect(error).toHaveBeenCalledTimes(2);
    expect(warning).toHaveBeenCalledTimes(1);
  });
});
