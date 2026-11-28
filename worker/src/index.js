const API_BASE = "https://api.github.com";
const MAX_FILE_BYTES = 900_000;
const SESSION_SECONDS = 12 * 60 * 60;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function jsonResponse(body, status, corsHeaders) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function base64UrlEncode(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function base64Encode(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64UrlDecode(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function corsHeaders(origin, env) {
  if (!env.SITE_ORIGIN || origin !== env.SITE_ORIGIN) return null;
  return {
    "Access-Control-Allow-Origin": env.SITE_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

function loginCacheKey(request) {
  const address = request.headers.get("CF-Connecting-IP") || "unknown";
  const url = new URL(request.url);
  url.pathname = `/__login-rate-limit/${encodeURIComponent(address)}`;
  url.search = "";
  return new Request(url);
}

async function signSession(env) {
  const payload = base64UrlEncode(
    encoder.encode(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS })),
  );
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(env.SESSION_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return `${payload}.${base64UrlEncode(new Uint8Array(signature))}`;
}

async function hasValidSession(request, env) {
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  const [payload, signature, extra] = token?.split(".") ?? [];
  if (!payload || !signature || extra) return false;
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(env.SESSION_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      base64UrlDecode(signature),
      encoder.encode(payload),
    );
    if (!valid) return false;
    const contents = JSON.parse(decoder.decode(base64UrlDecode(payload)));
    return Number.isInteger(contents.exp) && contents.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

async function loginBlocked(request) {
  if (!globalThis.caches?.default) return false;
  const cacheKey = loginCacheKey(request);
  const cached = await caches.default.match(cacheKey);
  const attempts = cached ? Number(await cached.text()) : 0;
  return attempts >= 10;
}

async function recordLoginFailure(request) {
  if (!globalThis.caches?.default) return;
  const cacheKey = loginCacheKey(request);
  const cached = await caches.default.match(cacheKey);
  const attempts = cached ? Number(await cached.text()) : 0;
  await caches.default.put(
    cacheKey,
    new Response(String(attempts + 1), { headers: { "Cache-Control": "max-age=600" } }),
  );
}

async function githubRequest(env, path, init = {}) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_OWNER || !env.GITHUB_REPOSITORY || !env.GITHUB_BRANCH) {
    throw new Error("O acesso ao repositório privado ainda não foi configurado.");
  }
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/vnd.github+json");
  headers.set("Authorization", `Bearer ${env.GITHUB_TOKEN}`);
  headers.set("X-GitHub-Api-Version", "2022-11-28");
  headers.set("User-Agent", "studio-larissa-sthefany-backup");
  return fetch(`${API_BASE}${path}`, { ...init, headers });
}

function fileEndpoint(env) {
  const owner = encodeURIComponent(env.GITHUB_OWNER);
  const repository = encodeURIComponent(env.GITHUB_REPOSITORY);
  const filepath = String(env.GITHUB_FILE_PATH || "base-dados.json")
    .split("/")
    .map(encodeURIComponent)
    .join("/");
  return `/repos/${owner}/${repository}/contents/${filepath}?ref=${encodeURIComponent(env.GITHUB_BRANCH || "main")}`;
}

async function getBackup(env) {
  const response = await githubRequest(env, fileEndpoint(env));
  if (response.status === 404) return { data: null, sha: null };
  if (!response.ok) throw new Error("Não foi possível ler base-dados.json no repositório privado.");
  const file = await response.json();
  if (
    file.encoding !== "base64" ||
    typeof file.content !== "string" ||
    typeof file.sha !== "string"
  ) {
    throw new Error("O arquivo base-dados.json excede o tamanho aceito ou está inválido.");
  }
  const bytes = Uint8Array.from(atob(file.content.replace(/\s/g, "")), (char) =>
    char.charCodeAt(0),
  );
  const data = JSON.parse(decoder.decode(bytes));
  return { data, sha: file.sha };
}

function isValidData(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  const lists = ["appointments", "clients", "services", "blocks", "settings"];
  return lists.every((key) => Array.isArray(data[key]));
}

async function saveBackup(env, request) {
  const contentLength = Number(request.headers.get("Content-Length") || 0);
  if (contentLength > MAX_FILE_BYTES) {
    return { error: "O arquivo de backup excede o limite de 900 KB.", status: 413 };
  }
  const bodyText = await request.text();
  if (encoder.encode(bodyText).length > MAX_FILE_BYTES) {
    return { error: "O arquivo de backup excede o limite de 900 KB.", status: 413 };
  }
  let body;
  try {
    body = JSON.parse(bodyText);
  } catch {
    return { error: "O conteúdo recebido não é um JSON válido.", status: 400 };
  }
  if (!isValidData(body?.data)) {
    return {
      error: "O backup deve conter agendamentos, clientes, serviços, bloqueios e configurações.",
      status: 400,
    };
  }
  if (body.sha !== null && typeof body.sha !== "string") {
    return {
      error: "A revisão do arquivo é inválida. Recarregue o site antes de salvar.",
      status: 400,
    };
  }

  const bytes = encoder.encode(`${JSON.stringify(body.data, null, 2)}\n`);
  if (bytes.length > MAX_FILE_BYTES) {
    return { error: "O arquivo base-dados.json excede o limite de 900 KB.", status: 413 };
  }
  const content = base64Encode(bytes);
  const url = fileEndpoint(env).split("?")[0];
  const payload = {
    message: "Atualizando backup automático da agenda",
    branch: env.GITHUB_BRANCH || "main",
    content,
    ...(body.sha ? { sha: body.sha } : {}),
  };
  const response = await githubRequest(env, url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (response.status === 409 || response.status === 422) {
    return {
      error:
        "O backup foi alterado em outro dispositivo. Recarregue a página para sincronizar antes de salvar novamente.",
      status: 409,
    };
  }
  if (!response.ok) {
    return {
      error: "Não foi possível atualizar base-dados.json no repositório privado.",
      status: 502,
    };
  }
  const result = await response.json();
  return { sha: result.content?.sha ?? null };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin, env);
    if (!cors) return new Response("Origem não autorizada.", { status: 403 });
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    if (url.pathname === "/auth/login" && request.method === "POST") {
      if (
        !env.BACKUP_PASSWORD ||
        env.BACKUP_PASSWORD.length < 20 ||
        !env.SESSION_SECRET ||
        env.SESSION_SECRET.length < 32
      ) {
        return jsonResponse({ error: "A senha do backup ainda não foi configurada." }, 503, cors);
      }
      if (await loginBlocked(request)) {
        return jsonResponse(
          { error: "Muitas tentativas. Aguarde 10 minutos e tente novamente." },
          429,
          cors,
        );
      }
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: "Informe a senha do backup." }, 400, cors);
      }
      if (typeof body.password !== "string" || body.password !== env.BACKUP_PASSWORD) {
        await recordLoginFailure(request);
        return jsonResponse({ error: "Senha do backup incorreta." }, 401, cors);
      }
      return jsonResponse({ token: await signSession(env) }, 200, cors);
    }

    if (url.pathname === "/api/data" && (request.method === "GET" || request.method === "PUT")) {
      if (!env.SESSION_SECRET || !(await hasValidSession(request, env))) {
        return jsonResponse({ error: "Sessão inválida ou expirada. Entre novamente." }, 401, cors);
      }
      try {
        if (request.method === "GET") {
          return jsonResponse(await getBackup(env), 200, cors);
        }
        const result = await saveBackup(env, request);
        return jsonResponse(
          result.error ? { error: result.error } : { sha: result.sha },
          result.status || 200,
          cors,
        );
      } catch (error) {
        console.error("Erro no backup privado do studio:", error);
        return jsonResponse(
          {
            error:
              error instanceof Error ? error.message : "Erro ao acessar o repositório privado.",
          },
          502,
          cors,
        );
      }
    }

    return jsonResponse({ error: "Endpoint não encontrado." }, 404, cors);
  },
};
