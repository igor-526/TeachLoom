import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SCRIPT = readFileSync(
  path.resolve(process.cwd(), "../../.docker-compose/nginx/heartbeat.js"),
  "utf8",
);

type FakeWindow = {
  top: unknown;
  location: { pathname: string };
  __tlHeartbeat?: boolean;
};

let visibility: DocumentVisibilityState = "visible";
let fetchMock: ReturnType<typeof vi.fn>;

function makeWindow(pathname = "/demo%201/index.html"): FakeWindow {
  const win: FakeWindow = { top: null, location: { pathname } };
  win.top = win;
  return win;
}

function runScript(win: FakeWindow) {
  const execute = new Function(
    "window",
    "document",
    "fetch",
    "setInterval",
    "clearInterval",
    SCRIPT,
  ) as (...args: unknown[]) => void;
  execute(win, document, fetchMock, setInterval, clearInterval);
}

function setVisibility(state: DocumentVisibilityState) {
  visibility = state;
  document.dispatchEvent(new Event("visibilitychange"));
}

async function flushPromises() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe("heartbeat.js", () => {
  const listeners: EventListenerOrEventListenerObject[] = [];
  const originalAdd = document.addEventListener.bind(document);

  beforeEach(() => {
    vi.useFakeTimers();
    visibility = "visible";
    fetchMock = vi.fn().mockResolvedValue({ status: 200 });
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => visibility,
    });
    vi.spyOn(document, "addEventListener").mockImplementation(
      (type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
        if (type === "visibilitychange") {
          listeners.push(listener);
        }
        originalAdd(type, listener, options);
      },
    );
  });

  afterEach(() => {
    for (const listener of listeners.splice(0)) {
      document.removeEventListener("visibilitychange", listener);
    }
    vi.restoreAllMocks();
    vi.useRealTimers();
    Reflect.deleteProperty(document, "visibilityState");
  });

  it("пингует сразу и каждые 60 с методом POST в путь проекта", () => {
    runScript(makeWindow());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/demo%201/_tl/ping", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      keepalive: true,
    });

    vi.advanceTimersByTime(59_999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("не пингует в скрытой вкладке и пингует сразу при возврате видимости", () => {
    visibility = "hidden";
    runScript(makeWindow());
    vi.advanceTimersByTime(180_000);
    expect(fetchMock).not.toHaveBeenCalled();

    setVisibility("visible");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    setVisibility("hidden");
    vi.advanceTimersByTime(180_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    setVisibility("visible");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("не запускается во фрейме, в том числе при недоступном top", () => {
    const framed = makeWindow();
    framed.top = {};
    runScript(framed);

    const crossOrigin = makeWindow();
    Object.defineProperty(crossOrigin, "top", {
      get() {
        throw new Error("SecurityError");
      },
    });
    runScript(crossOrigin);

    vi.advanceTimersByTime(120_000);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("запускается однократно при повторном исполнении", () => {
    const win = makeWindow();
    runScript(win);
    runScript(win);

    expect(win.__tlHeartbeat).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("останавливается после ответа 401", async () => {
    fetchMock.mockResolvedValue({ status: 401 });
    runScript(makeWindow());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await flushPromises();

    vi.advanceTimersByTime(180_000);
    setVisibility("hidden");
    setVisibility("visible");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("игнорирует ошибки сети и 429 без остановки", async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError("network"))
      .mockResolvedValueOnce({ status: 429 })
      .mockImplementationOnce(() => {
        throw new Error("sync");
      });
    runScript(makeWindow());
    await flushPromises();
    vi.advanceTimersByTime(60_000);
    await flushPromises();
    vi.advanceTimersByTime(60_000);
    vi.advanceTimersByTime(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});
