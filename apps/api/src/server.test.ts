import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import { createApiServer } from "./server.js";

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createApiServer();
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("server did not bind to a port");
  }
  baseUrl = `http://localhost:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});

describe("createApiServer", () => {
  it("returns 400 for a malformed JSON body instead of crashing", async () => {
    const response = await fetch(`${baseUrl}/policy/evaluate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{ not valid json ",
      signal: AbortSignal.timeout(3000),
    });

    expect(response.status).toBe(400);
    const json = (await response.json()) as { error?: string };
    expect(json.error).toBe("Request body is not valid JSON");
  });

  it("still serves valid requests after a malformed one", async () => {
    const response = await fetch(`${baseUrl}/health`, {
      signal: AbortSignal.timeout(3000),
    });

    expect(response.status).toBe(200);
    const json = (await response.json()) as { ok?: boolean };
    expect(json.ok).toBe(true);
  });
});
