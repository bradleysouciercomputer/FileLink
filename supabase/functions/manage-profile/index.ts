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
  const secretKey = resolveKey(
    "SUPABASE_SECRET_KEYS",
    "SUPABASE_SECRET_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
  );
  if (!url || !secretKey) throw new Error("The profile service is not configured.");
  return createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function cleanupUnusedAvatars(
  admin: ReturnType<typeof getAdminClient>,
  userId: string,
  keepPath: string | null,
) {
  const storage = admin.storage.from("avatars");
  const unusedPaths: string[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await storage.list(userId, {
      limit: 1000,
      offset,
      sortBy: { column: "name", order: "asc" },
    });

    if (error) {
      console.error("Avatar storage listing failed:", error.message);
      return { deleted_count: 0, pending_count: 1 };
    }

    const entries = data || [];
    for (const entry of entries) {
      // Avatars are stored directly inside the user's UUID folder.
      if (!entry.id || !entry.name) continue;
      const path = userId + "/" + entry.name;
      if (path !== keepPath) unusedPaths.push(path);
    }

    if (entries.length < 1000) break;
    offset += entries.length;
  }

  let deletedCount = 0;
  let pendingCount = 0;

  for (let index = 0; index < unusedPaths.length; index += 1000) {
    const batch = unusedPaths.slice(index, index + 1000);
    const { error } = await storage.remove(batch);
    if (error) {
      console.error("Unused avatar removal failed:", error.message);
      pendingCount += batch.length;
    } else {
      deletedCount += batch.length;
    }
  }

  return { deleted_count: deletedCount, pending_count: pendingCount };
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return respond({ error: "Method not allowed." }, 405);
  }

  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return respond({ error: "Sign in to manage your profile." }, 401);

  let admin: ReturnType<typeof getAdminClient>;
  try {
    admin = getAdminClient();
  } catch (error) {
    console.error("Profile service configuration error:", error);
    return respond({ error: "The profile service is not configured." }, 500);
  }

  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) {
    return respond({ error: "Your sign-in session is no longer valid. Please sign in again." }, 401);
  }
  const user = authData.user;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return respond({ error: "Invalid profile form." }, 400);
  }

  const displayName = String(form.get("display_name") || "").trim();
  const bio = String(form.get("bio") || "").trim();
  const requestedUsername = String(form.get("username") || "").trim().toLowerCase();
  const removeAvatar = String(form.get("remove_avatar") || "") === "true";
  const avatarValue = form.get("avatar");
  const avatarFile = avatarValue instanceof File && avatarValue.size > 0
    ? avatarValue
    : null;

  if (!displayName || displayName.length > 40) {
    return respond({ error: "Your display name must be between 1 and 40 characters." }, 400);
  }
  if (bio.length > 240) {
    return respond({ error: "Your bio must be 240 characters or fewer." }, 400);
  }
  if (avatarFile && removeAvatar) {
    return respond({ error: "Choose a photo or remove the current photo, not both." }, 400);
  }
  if (avatarFile && avatarFile.size > 2 * 1024 * 1024) {
    return respond({ error: "Profile photos must be 2 MiB or smaller." }, 400);
  }

  const allowedTypes: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
  };
  if (avatarFile && !allowedTypes[avatarFile.type]) {
    return respond({ error: "Choose a JPG, PNG, WebP, or GIF image." }, 400);
  }

  const { data: existingProfile, error: profileLookupError } = await admin
    .from("profiles")
    .select("id, username, display_name, bio, avatar_path, created_at, updated_at")
    .eq("id", user.id)
    .maybeSingle();

  if (profileLookupError) {
    console.error("Profile lookup failed:", profileLookupError.message);
    return respond({ error: "Unable to load your current profile." }, 500);
  }

  if (existingProfile) {
    if (requestedUsername && requestedUsername !== existingProfile.username) {
      return respond({ error: "Usernames cannot be changed after profile creation." }, 400);
    }
  } else if (!/^[a-z0-9_]{3,24}$/.test(requestedUsername)) {
    return respond({
      error: "Your username must be 3–24 characters and use only lowercase letters, numbers, and underscores.",
    }, 400);
  }

  let uploadedPath: string | null = null;
  let nextAvatarPath = existingProfile?.avatar_path || null;

  if (avatarFile) {
    uploadedPath = user.id + "/" + crypto.randomUUID() + "." + allowedTypes[avatarFile.type];
    const { error: uploadError } = await admin.storage
      .from("avatars")
      .upload(uploadedPath, new Uint8Array(await avatarFile.arrayBuffer()), {
        cacheControl: "3600",
        contentType: avatarFile.type,
        upsert: false,
      });

    if (uploadError) {
      console.error("Profile photo upload failed:", uploadError.message);
      return respond({ error: "Unable to upload your profile photo." }, 500);
    }
    nextAvatarPath = uploadedPath;
  } else if (removeAvatar) {
    nextAvatarPath = null;
  }

  const profileValues = {
    display_name: displayName,
    bio,
    avatar_path: nextAvatarPath,
    updated_at: new Date().toISOString(),
  };

  const write = existingProfile
    ? await admin
        .from("profiles")
        .update(profileValues)
        .eq("id", user.id)
        .select("id, username, display_name, bio, avatar_path, created_at, updated_at")
        .single()
    : await admin
        .from("profiles")
        .insert({
          id: user.id,
          username: requestedUsername,
          ...profileValues,
        })
        .select("id, username, display_name, bio, avatar_path, created_at, updated_at")
        .single();

  if (write.error || !write.data) {
    if (uploadedPath) {
      const { error: rollbackError } = await admin.storage.from("avatars").remove([uploadedPath]);
      if (rollbackError) {
        console.error("Failed to remove an uncommitted profile photo:", rollbackError.message);
      }
    }

    if (write.error?.code === "23505") {
      return respond({
        code: "USERNAME_TAKEN",
        error: "That username is already taken. Please choose another.",
      }, 409);
    }
    console.error("Profile save failed:", write.error?.message);
    return respond({ error: "Unable to save your profile." }, 500);
  }

  // Keep exactly the selected photo (or none) in this user's avatar folder.
  // This also removes orphaned photos left by earlier client-side cleanup failures.
  const cleanup = await cleanupUnusedAvatars(admin, user.id, nextAvatarPath);

  return respond({
    profile: write.data,
    cleanup,
  });
});
