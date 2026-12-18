import { describe, expect, it } from "vitest";
import { parseErrorDetail } from "./errors";

function jsonResponse(status: number, body: unknown, contentType = "application/json") {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": contentType },
  });
}

describe("parseErrorDetail", () => {
  it("читает строковый detail", async () => {
    const detail = await parseErrorDetail(
      jsonResponse(400, { detail: "Некорректный параметр" }),
    );
    expect(detail).toBe("Некорректный параметр");
  });

  it("не пропускает HTML/traceback", async () => {
    const detail = await parseErrorDetail(
      jsonResponse(500, { detail: "<html>Traceback (most recent call last)</html>" }),
    );
    expect(detail).toMatch(/500/);
    expect(detail).not.toMatch(/html/i);
  });

  it("fallback для не-JSON", async () => {
    const response = new Response("<html>boom</html>", {
      status: 500,
      headers: { "content-type": "text/html" },
    });
    await expect(parseErrorDetail(response)).resolves.toMatch(/500/);
  });
});
