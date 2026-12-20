import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getKeys(name: string): Record<string, string> {
  const raw = Deno.env.get(name);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function resolveKey(mapName: string, singleName: string, legacyName: string): string | undefined {
  const mappedName = getKeys(mapName).default;
  const mappedValue = mappedName ? Deno.env.get(mappedName) : undefined;
  return mappedValue ||
    Deno.env.get(singleName) ||
    Deno.env.get(legacyName);
}

function getAdminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const secretKey =
    resolveKey("SUPABASE_SECRET_KEYS", "SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !secretKey) throw new Error("The file settings service is not configured.");
  return createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function getUser(request: Request) {
  const token = (request.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return null;

  const url = Deno.env.get("SUPABASE_URL");
  const publishableKey =
    resolveKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY");
  if (!url || !publishableKey) return null;

  const authClient = createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return respond({ error: "Method not allowed." }, 405);
  }

  const user = await getUser(request);
  if (!user) return respond({ error: "Sign in to change file settings." }, 401);

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return respond({ error: "Invalid request body." }, 400);
  }

  const shareId = typeof payload.share_id === "string" ? payload.share_id.trim() : "";
  if (!uuidPattern.test(shareId)) {
    return respond({ error: "A valid file is required." }, 400);
  }
  if (typeof payload.is_private !== "boolean" || typeof payload.comments_enabled !== "boolean") {
    return respond({ error: "Choose valid privacy and comment settings." }, 400);
  }

  let admin;
  try {
    admin = getAdminClient();
  } catch (error) {
    console.error("File settings service configuration error:", error);
    return respond({ error: "The file settings service is not configured." }, 500);
  }

  const { data: file, error: lookupError } = await admin
    .from("files")
    .select("id, owner_id, filename, storage_path, is_private, comments_enabled")
    .eq("share_id", shareId)
    .maybeSingle();

  if (lookupError) {
    console.error("File settings lookup failed:", lookupError.message);
    return respond({ error: "Unable to load file settings." }, 500);
  }
  if (!file) return respond({ error: "This file does not exist." }, 404);
  if (file.owner_id !== user.id) {
    return respond({ error: "Only the file owner can change these settings." }, 403);
  }

  const privacyChanged = Boolean(file.is_private) !== payload.is_private;
  let nextStoragePath = file.storage_path;

  if (privacyChanged) {
    const safeName = file.filename.replace(/[^\w.\-()\s]/g, "_").slice(-160) || "file";
    nextStoragePath = file.owner_id + "/" + crypto.randomUUID() + "/" + safeName;

    const { error: moveError } = await admin.storage
      .from("files")
      .move(file.storage_path, nextStoragePath);

    if (moveError) {
      console.error("Storage path rotation failed:", moveError.message);
      return respond({ error: "Unable to update file privacy. The file itself was not changed." }, 500);
    }
  }

  const { data: updated, error: updateError } = await admin
    .from("files")
    .update({
      storage_path: nextStoragePath,
      is_private: payload.is_private,
      comments_enabled: payload.comments_enabled,
    })
    .eq("id", file.id)
    .eq("owner_id", user.id)
    .select("share_id, is_private, comments_enabled")
    .single();

  if (updateError || !updated) {
    if (privacyChanged) {
      const { error: rollbackError } = await admin.storage
        .from("files")
        .move(nextStoragePath, file.storage_path);
      if (rollbackError) {
        console.error("Storage path rollback failed:", rollbackError.message);
      }
    }
    console.error("File settings update failed:", updateError?.message || "No updated file returned");
    return respond({ error: "Unable to save file settings." }, 500);
  }

  return respond({
    success: true,
    file: {
      share_id: updated.share_id,
      is_private: updated.is_private,
      comments_enabled: updated.comments_enabled,
    },
  });
});
