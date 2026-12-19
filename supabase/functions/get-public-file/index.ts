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
  const secretKeysRaw = Deno.env.get("SUPABASE_SECRET_KEYS");
  let secretKey: string | undefined;

  try {
    if (secretKeysRaw) {
      const secretKeys = JSON.parse(secretKeysRaw);
      secretKey = secretKeys.default;
    }
  } catch {
    return respond({ error: "The file service is not configured." }, 500);
  }

  secretKey = secretKey || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !secretKey) {
    return respond({ error: "The file service is not configured." }, 500);
  }

  const admin = createClient(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const { data, error } = await admin
    .from("files")
    .select("share_id, filename, storage_path, mime_type, size_bytes, created_at")
    .eq("share_id", shareId)
    .maybeSingle();

  if (error) {
    console.error("Public file metadata lookup failed:", error.message);
    return respond({ error: "Unable to load this file." }, 500);
  }
  if (!data) {
    return respond({ error: "This file does not exist or has been deleted." }, 404);
  }

  return respond({
    file: {
      share_id: data.share_id,
      filename: data.filename,
      storage_path: data.storage_path,
      mime_type: data.mime_type,
      size_bytes: Number(data.size_bytes),
      created_at: data.created_at,
    },
  });
});
