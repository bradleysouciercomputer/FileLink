import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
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

async function getUser(request: Request) {
  const token = (request.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return null;

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey =
    resolveKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY");
  if (!supabaseUrl || !publishableKey) return null;

  const authClient = createClient(supabaseUrl, publishableKey, {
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
  if (request.method !== "GET") {
    return respond({ error: "Method not allowed." }, 405);
  }

  const shareId = new URL(request.url).searchParams.get("share_id")?.trim();
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!shareId || !uuidPattern.test(shareId)) {
    return respond({ error: "A valid file link is required." }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const secretKey =
    resolveKey("SUPABASE_SECRET_KEYS", "SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !secretKey) {
    return respond({ error: "The file service is not configured." }, 500);
  }

  const admin = createClient(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const user = await getUser(request);

  const { data, error } = await admin
    .from("files")
    .select("share_id, owner_id, filename, storage_path, mime_type, size_bytes, created_at, is_private, comments_enabled")
    .eq("share_id", shareId)
    .maybeSingle();

  if (error) {
    console.error("File metadata lookup failed:", error.message);
    return respond({ error: "Unable to load this file." }, 500);
  }
  if (!data) {
    return respond({ error: "This file does not exist or has been deleted." }, 404);
  }
  if (data.is_private && user?.id !== data.owner_id) {
    return respond({ error: "This file is private or does not exist." }, 404);
  }

  const { data: uploaderProfile, error: uploaderError } = await admin
    .from("profiles")
    .select("username, display_name, avatar_path")
    .eq("id", data.owner_id)
    .maybeSingle();

  if (uploaderError) {
    console.error("Uploader profile lookup failed:", uploaderError.message);
    return respond({ error: "Unable to load this file." }, 500);
  }

  const uploader = uploaderProfile
    ? {
        username: uploaderProfile.username,
        display_name: uploaderProfile.display_name,
        avatar_url: uploaderProfile.avatar_path
          ? admin.storage.from("avatars").getPublicUrl(uploaderProfile.avatar_path).data.publicUrl
          : null,
      }
    : null;

  const { data: signedData, error: signedError } = await admin.storage
    .from("files")
    .createSignedUrl(data.storage_path, 3600);

  if (signedError || !signedData?.signedUrl) {
    console.error("File URL signing failed:", signedError?.message || "No signed URL returned");
    return respond({ error: "Unable to open this file right now." }, 500);
  }

  return respond({
    file: {
      share_id: data.share_id,
      filename: data.filename,
      file_url: signedData.signedUrl,
      mime_type: data.mime_type,
      size_bytes: Number(data.size_bytes),
      created_at: data.created_at,
      uploader,
      is_private: Boolean(data.is_private),
      comments_enabled: data.comments_enabled !== false,
      url_expires_in: 3600,
    },
  });
});
