import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import worker from "./index.js";

const originalFetch = globalThis.fetch;
const cacheEntries = new Map();
const backup = {
  appointments: [],
  clients: [],
  services: [],
  blocks: [],
  settings: [],
};
let githubSha = "first-sha";
let writtenData;

const env = {
  BACKUP_PASSWORD: "a-secure-test-password",
  SESSION_SECRET: "a-random-session-secret-for-worker-tests",
  GITHUB_TOKEN: "test-token",
  GITHUB_OWNER: "studio-owner",
  GITHUB_REPOSITORY: "studio-data",
  GITHUB_BRANCH: "main",
  GITHUB_FILE_PATH: "base-dados.json",
  SITE_ORIGIN: "https://studio.example",
};

function request(path, { method = "GET", token, body, origin = env.SITE_ORIGIN } = {}) {
  const headers = new Headers({ Origin: origin });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (body !== undefined) headers.set("Content-Type", "application/json");
  return new Request(`https://backup.example${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function json(response) {
  return response.json();
}

before(() => {
  globalThis.caches = {
    default: {
      async match(key) {
        return cacheEntries.get(key.url)?.clone();
      },
      async put(key, value) {
        cacheEntries.set(key.url, value.clone());
      },
    },
  };
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    if (init.method === "PUT") {
      const body = JSON.parse(String(init.body));
      writtenData = JSON.parse(Buffer.from(body.content, "base64").toString("utf8"));
      githubSha = `updated-${githubSha}`;
      return Response.json({ content: { sha: githubSha } }, { status: 201 });
    }
    return new Response("Not Found", { status: 404 });
  };
});

after(() => {
  globalThis.fetch = originalFetch;
  delete globalThis.caches;
});

describe("private GitHub backup Worker", () => {
  it("only accepts requests from the configured studio origin", async () => {
    const response = await worker.fetch(
      request("/auth/login", { origin: "https://evil.example" }),
      env,
    );
    assert.equal(response.status, 403);
  });

  it("requires a password before reading or writing the data file", async () => {
    const response = await worker.fetch(request("/api/data"), env);
    assert.equal(response.status, 401);
    assert.match((await json(response)).error, /sessão inválida/i);
  });

  it("authenticates, reads the private file and commits updated JSON", async () => {
    const login = await worker.fetch(
      request("/auth/login", { method: "POST", body: { password: env.BACKUP_PASSWORD } }),
      env,
    );
    assert.equal(login.status, 200);
    const { token } = await json(login);
    assert.equal(typeof token, "string");

    const read = await worker.fetch(request("/api/data", { token }), env);
    assert.deepEqual(await json(read), { data: null, sha: null });

    const write = await worker.fetch(
      request("/api/data", { method: "PUT", token, body: { data: backup, sha: null } }),
      env,
    );
    assert.equal(write.status, 200);
    assert.deepEqual(await json(write), { sha: githubSha });
    assert.deepEqual(writtenData, backup);
  });

  it("rejects malformed or oversized backups before writing", async () => {
    const login = await worker.fetch(
      request("/auth/login", { method: "POST", body: { password: env.BACKUP_PASSWORD } }),
      env,
    );
    const { token } = await json(login);
    const invalid = await worker.fetch(
      request("/api/data", {
        method: "PUT",
        token,
        body: { data: { appointments: [] }, sha: null },
      }),
      env,
    );
    assert.equal(invalid.status, 400);

    const large = await worker.fetch(
      request("/api/data", {
        method: "PUT",
        token,
        body: { data: { ...backup, clients: [{ notes: "x".repeat(900_000) }] }, sha: null },
      }),
      env,
    );
    assert.equal(large.status, 413);
  });
});
