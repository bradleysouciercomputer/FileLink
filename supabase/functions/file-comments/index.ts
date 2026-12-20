import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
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
  if (!url || !secretKey) throw new Error("The comment service is not configured.");
  return createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function getUser(request: Request) {
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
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
  if (!["GET", "POST", "DELETE"].includes(request.method)) {
    return respond({ error: "Method not allowed." }, 405);
  }

  const url = new URL(request.url);
  const shareId = url.searchParams.get("share_id")?.trim();
  if (!shareId || !uuidPattern.test(shareId)) {
    return respond({ error: "A valid file link is required." }, 400);
  }

  let admin;
  try {
    admin = getAdminClient();
  } catch (error) {
    console.error("Comment service configuration error:", error);
    return respond({ error: "The comment service is not configured." }, 500);
  }

  const { data: file, error: fileError } = await admin
    .from("files")
    .select("id, owner_id, is_private, comments_enabled")
    .eq("share_id", shareId)
    .maybeSingle();

  if (fileError) {
    console.error("Comment file lookup failed:", fileError.message);
    return respond({ error: "Unable to load comments." }, 500);
  }
  if (!file) {
    return respond({ error: "This file does not exist or has been deleted." }, 404);
  }

  const user = await getUser(request);
  if (file.is_private && user?.id !== file.owner_id) {
    return respond({ error: "This file is private or does not exist." }, 404);
  }

  if (request.method === "GET") {
    const { data: recentComments, count, error } = await admin
      .from("file_comments")
      .select("id, author_id, body, created_at, parent_comment_id", { count: "exact" })
      .eq("file_id", file.id)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error("Comment list lookup failed:", error.message);
      return respond({ error: "Unable to load comments." }, 500);
    }

    // Include every ancestor needed to render the latest comments as complete
    // threads, even when the parent comment is older than the latest 100.
    const commentsById = new Map(
      (recentComments || []).map((comment) => [comment.id, comment]),
    );
    let pendingParentIds = Array.from(new Set(
      (recentComments || [])
        .map((comment) => comment.parent_comment_id)
        .filter((id): id is string => Boolean(id) && !commentsById.has(id)),
    ));

    for (let depth = 0; pendingParentIds.length > 0 && depth < 25; depth += 1) {
      const { data: ancestors, error: ancestorError } = await admin
        .from("file_comments")
        .select("id, author_id, body, created_at, parent_comment_id")
        .eq("file_id", file.id)
        .in("id", pendingParentIds);

      if (ancestorError) {
        console.error("Comment thread lookup failed:", ancestorError.message);
        return respond({ error: "Unable to load comments." }, 500);
      }

      const newlyLoaded = ancestors || [];
      for (const ancestor of newlyLoaded) commentsById.set(ancestor.id, ancestor);
      const loadedIds = new Set(commentsById.keys());
      pendingParentIds = Array.from(new Set(
        newlyLoaded
          .map((comment) => comment.parent_comment_id)
          .filter((id): id is string => Boolean(id) && !loadedIds.has(id)),
      ));
    }

    const orderedComments = Array.from(commentsById.values()).sort(
      (left, right) => new Date(left.created_at).getTime() - new Date(right.created_at).getTime(),
    );
    const authorIds = Array.from(new Set(orderedComments.map((comment) => comment.author_id)));
    const { data: authorProfiles, error: profilesError } = authorIds.length
      ? await admin
          .from("profiles")
          .select("id, username, display_name, avatar_path")
          .in("id", authorIds)
      : { data: [], error: null };

    if (profilesError) {
      console.error("Comment profile lookup failed:", profilesError.message);
      return respond({ error: "Unable to load comments." }, 500);
    }

    const profileById = new Map(
      (authorProfiles || []).map((profile) => [profile.id, profile]),
    );

    return respond({
      comments_enabled: file.comments_enabled !== false,
      comment_count: count || 0,
      comments: orderedComments.map((comment) => {
        const authorProfile = profileById.get(comment.author_id);
        const avatarUrl = authorProfile?.avatar_path
          ? admin.storage.from("avatars").getPublicUrl(authorProfile.avatar_path).data.publicUrl
          : null;
        return {
          id: comment.id,
          parent_comment_id: comment.parent_comment_id || null,
          body: comment.body,
          created_at: comment.created_at,
          username: authorProfile?.username || null,
          display_name: authorProfile?.display_name || null,
          avatar_url: avatarUrl,
          author_label:
            comment.author_id === file.owner_id
              ? "File owner"
              : user?.id === comment.author_id
                ? "You"
                : "FileLink member",
          can_delete:
            Boolean(user) &&
            (user!.id === comment.author_id || user!.id === file.owner_id),
        };
      }),
    });
  }

  if (!user) {
    return respond({ error: "Sign in to comment on files." }, 401);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return respond({ error: "Invalid request body." }, 400);
  }

  if (request.method === "POST") {
    if (file.comments_enabled === false) {
      return respond({ error: "Comments are turned off by the file owner." }, 403);
    }

    const { data: authorProfile, error: profileError } = await admin
      .from("profiles")
      .select("username, display_name, avatar_path")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      console.error("Comment author profile lookup failed:", profileError.message);
      return respond({ error: "Unable to verify your profile." }, 500);
    }
    if (!authorProfile) {
      return respond({ error: "Complete your FileLink profile before commenting." }, 403);
    }

    const rawParentId = payload.parent_comment_id;
    const parentCommentId =
      rawParentId === undefined || rawParentId === null || rawParentId === ""
        ? null
        : typeof rawParentId === "string" && uuidPattern.test(rawParentId)
          ? rawParentId
          : undefined;

    if (parentCommentId === undefined) {
      return respond({ error: "A valid comment to reply to is required." }, 400);
    }

    if (parentCommentId) {
      const { data: parentComment, error: parentError } = await admin
        .from("file_comments")
        .select("id")
        .eq("id", parentCommentId)
        .eq("file_id", file.id)
        .maybeSingle();

      if (parentError) {
        console.error("Reply parent lookup failed:", parentError.message);
        return respond({ error: "Unable to load the comment you are replying to." }, 500);
      }
      if (!parentComment) {
        return respond({ error: "That comment no longer exists on this file." }, 404);
      }
    }

    const body = typeof payload.body === "string" ? payload.body.trim() : "";
    if (!body) return respond({ error: "Write a comment first." }, 400);
    if (body.length > 3000) {
      return respond({ error: "Comments must be 3,000 characters or fewer." }, 400);
    }

    const recentCutoff = new Date(Date.now() - 5000).toISOString();
    const { count, error: rateLimitError } = await admin
      .from("file_comments")
      .select("id", { count: "exact", head: true })
      .eq("file_id", file.id)
      .eq("author_id", user.id)
      .gte("created_at", recentCutoff);

    if (rateLimitError) {
      console.error("Comment rate-limit lookup failed:", rateLimitError.message);
      return respond({ error: "Unable to post your comment." }, 500);
    }
    if ((count || 0) > 0) {
      return respond({ error: "Please wait a few seconds before posting another comment." }, 429);
    }

    const { data: comment, error } = await admin
      .from("file_comments")
      .insert({
        file_id: file.id,
        author_id: user.id,
        body,
        parent_comment_id: parentCommentId,
      })
      .select("id, body, created_at, parent_comment_id")
      .single();

    if (error) {
      console.error("Comment insert failed:", error.message);
      return respond({ error: "Unable to post your comment." }, 500);
    }

    return respond({
      comment: {
        id: comment.id,
        parent_comment_id: comment.parent_comment_id || null,
        body: comment.body,
        created_at: comment.created_at,
        username: authorProfile.username,
        display_name: authorProfile.display_name,
        avatar_url: authorProfile.avatar_path
          ? admin.storage.from("avatars").getPublicUrl(authorProfile.avatar_path).data.publicUrl
          : null,
        author_label: user.id === file.owner_id ? "File owner" : "You",
        can_delete: true,
      },
    }, 201);
  }

  const commentId =
    typeof payload.comment_id === "string" ? payload.comment_id.trim() : "";
  if (!uuidPattern.test(commentId)) {
    return respond({ error: "A valid comment is required." }, 400);
  }

  const { data: comment, error: commentError } = await admin
    .from("file_comments")
    .select("id, author_id")
    .eq("id", commentId)
    .eq("file_id", file.id)
    .maybeSingle();

  if (commentError) {
    console.error("Comment lookup failed:", commentError.message);
    return respond({ error: "Unable to delete this comment." }, 500);
  }
  if (!comment) return respond({ error: "This comment no longer exists." }, 404);
  if (comment.author_id !== user.id && file.owner_id !== user.id) {
    return respond({ error: "You can only delete your own comments." }, 403);
  }

  const { error: deleteError } = await admin
    .from("file_comments")
    .delete()
    .eq("id", commentId)
    .eq("file_id", file.id);

  if (deleteError) {
    console.error("Comment delete failed:", deleteError.message);
    return respond({ error: "Unable to delete this comment." }, 500);
  }

  return respond({ success: true, comment_id: commentId });
});
