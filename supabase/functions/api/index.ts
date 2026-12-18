import postgres from "npm:postgres@3.4.7";
import { execute } from "./workspace.js";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, {
  prepare: false,
  max: 2,
  idle_timeout: 45,
  connect_timeout: 10,
});
const publishableKeys = JSON.parse(
  Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}",
);
const projectKey = publishableKeys.default ||
  Object.values(publishableKeys)[0] ||
  Deno.env.get("SUPABASE_ANON_KEY");
const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") || "*",
  "Access-Control-Allow-Headers":
    "authorization,apikey,content-type,x-client-info",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Cache-Control": "no-store",
};
const fail = (status: number, error: string) =>
  Response.json({ success: false, error }, { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  const began = performance.now();
  let calls = 0;
  const trace = Deno.env.get("OSDB_TRACE") === "1";
  if (trace) console.info("osdb-546-v2 request", req.method);
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return fail(401, "Please sign in");
  try {
    // Verify every access token with this project's Auth service, including
    // asymmetric JWTs. Never trust a client-supplied subject or role.
    const response = await fetch(
      Deno.env.get("SUPABASE_URL")! + "/auth/v1/user",
      {
        headers: { authorization, apikey: projectKey },
      },
    );
    if (!response.ok) {
      return fail(401, "Session expired. Please sign in again.");
    }
    const user = await response.json();
    if (!user.id || user.is_anonymous || !user.email_confirmed_at) {
      return fail(403, "Confirm your email first");
    }
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/(?:functions\/v1\/)?api(?=\/)/, "");
    const raw = await req.text();
    if (raw.length > 65536) return fail(413, "Request too large");
    const body = raw ? JSON.parse(raw) : {};
    if (!body || Array.isArray(body) || typeof body !== "object") {
      return fail(400, "Expected a JSON object");
    }
    if (trace) console.info("osdb-546-v2 authenticated", path);
    const result: { status: number; headers: object; data: unknown } = await sql
      .begin(async (tx) =>
        execute(
          (text: string, values: never[] = []) => {
            calls++;
            if (trace && (calls === 1 || calls % 4 === 0)) {
              console.info("osdb-546-v2 SQL", path, calls);
            }
            return tx.unsafe(text, values);
          },
          user.id,
          req.method,
          path,
          Object.fromEntries(url.searchParams),
          body,
        )
      );
    if (trace) {
      console.info(
        "osdb-546-v2 committed",
        path,
        calls,
        Math.round(performance.now() - began),
        "ms elapsed",
      );
    }
    const init = {
      status: result.status,
      headers: {
        ...cors,
        ...result.headers,
        "X-OSDB-Build": "546-v2",
        "X-OSDB-Queries": String(calls),
      },
    };
    return typeof result.data === "string"
      ? new Response(result.data, init)
      : Response.json(result.data, init);
  } catch (error) {
    const e = error as Error & { code?: string; statusCode?: number };
    if (e.code === "23505") return fail(409, "This record already exists");
    if (e.code || e instanceof TypeError) {
      console.error("API error", e.code || e.name);
      return fail(
        500,
        "Operation failed. Check the database migration and function logs.",
      );
    }
    return fail(e.statusCode || 400, e.message || "Invalid request");
  }
});
