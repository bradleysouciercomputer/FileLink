import { useEffect, useMemo, useRef, useState } from "react";
import { M3eAppBar } from "@m3e/react/app-bar";
import { M3eAvatar } from "@m3e/react/avatar";
import { M3eButton } from "@m3e/react/button";
import { M3eCallout } from "@m3e/react/callout";
import { M3eCard } from "@m3e/react/card";
import { M3eContentPane } from "@m3e/react/content-pane";
import { M3eDialog } from "@m3e/react/dialog";
import { M3eDivider } from "@m3e/react/divider";
import { M3eHeading } from "@m3e/react/heading";
import { M3eIcon } from "@m3e/react/icon";
import { M3eIconButton } from "@m3e/react/icon-button";
import { M3eList } from "@m3e/react/list";
import { M3eListItem } from "@m3e/react/list";
import { M3eMenu } from "@m3e/react/menu";
import { M3eMenuGap } from "@m3e/react/menu";
import { M3eMenuItem } from "@m3e/react/menu";
import { M3eMenuTrigger } from "@m3e/react/menu";
import { M3eCircularProgressIndicator } from "@m3e/react/progress-indicator";
import { M3eLinearProgressIndicator } from "@m3e/react/progress-indicator";
import { M3eSwitch } from "@m3e/react/switch";
import { M3eTextField } from "@m3e/react/text-field";
import { M3eTextarea } from "@m3e/react/textarea";
import { M3eTheme } from "@m3e/react/theme";
import "@m3e/icons/outlined/account_circle";
import "@m3e/icons/outlined/arrow_back";
import "@m3e/icons/outlined/audio_file";
import "@m3e/icons/outlined/cloud_upload";
import "@m3e/icons/outlined/close";
import "@m3e/icons/outlined/content_copy";
import "@m3e/icons/outlined/delete";
import "@m3e/icons/outlined/download";
import "@m3e/icons/outlined/image";
import "@m3e/icons/outlined/insert_drive_file";
import "@m3e/icons/outlined/logout";
import "@m3e/icons/outlined/picture_as_pdf";
import "@m3e/icons/outlined/settings";
import "@m3e/icons/outlined/video_file";
import { supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase.js";

const BUCKET = "files";
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const TEXT_PREVIEW_LIMIT = 2 * 1024 * 1024;

async function fetchWithSessionRefresh(url, options) {
  let response = await fetch(url, options);
  if (response.status !== 401) return response;

  // The browser can retain a locally cached session after its access token
  // has become invalid on the Auth server. Refresh once, then retry the write.
  const { data, error } = await supabase.auth.refreshSession();
  if (error || !data.session?.access_token) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    throw new Error("Your sign-in session has expired. Please sign in again.");
  }

  response = await fetch(url, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: "Bearer " + data.session.access_token,
    },
  });

  if (response.status === 401) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    throw new Error("Your sign-in session is no longer valid. Please sign in again.");
  }

  return response;
}

function getSiteUrl() {
  return window.location.origin + window.location.pathname;
}

function formatBytes(value) {
  const bytes = Number(value) || 0;
  if (bytes < 1024) return bytes + " B";
  const units = ["KB", "MB", "GB", "TB"];
  let size = bytes / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return size.toFixed(size >= 10 ? 1 : 2) + " " + units[unit];
}

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function shareUrl(shareId) {
  return getSiteUrl() + "#/file/" + shareId;
}

function profilePhotoUrl(path) {
  if (!path) return "";
  return supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
}

function safeStorageName(filename) {
  const cleaned = filename.replace(/[^\w.\-()\s]/g, "_").slice(-160);
  return cleaned || "file";
}

function FileTypeIcon({ mimeType }) {
  if (mimeType && mimeType.startsWith("image/")) return <M3eIcon name="image" />;
  if (mimeType === "application/pdf") return <M3eIcon name="picture_as_pdf" />;
  if (mimeType && mimeType.startsWith("video/")) return <M3eIcon name="video_file" />;
  if (mimeType && mimeType.startsWith("audio/")) return <M3eIcon name="audio_file" />;
  return <M3eIcon name="insert_drive_file" />;
}

function ProfileAvatar({ src, alt = "", children }) {
  return (
    <M3eAvatar>
      {src ? <img src={src} alt={alt} /> : children}
    </M3eAvatar>
  );
}

function DismissibleAlert({ severity, onClose, children }) {
  const variant = severity === "error" ? "error" : severity === "info" ? "primary" : severity === "warning" ? "secondary" : "tertiary";
  const icon = severity === "error" ? "error" : severity === "warning" ? "warning" : severity === "success" ? "check_circle" : "info";
  return (
    <M3eCallout variant={variant}>
      <M3eIcon slot="icon" name={icon} />
      {children}
      {onClose ? (
        <M3eIconButton aria-label="Close" onClick={onClose}>
          <M3eIcon name="close" />
        </M3eIconButton>
      ) : null}
    </M3eCallout>
  );
}

function AppHeader({ session, profile, onSignOut, onHome, onSignIn, onProfile, publicPage = false }) {
  const menuId = "filelink-account-menu";
  return (
    <>
      <M3eAppBar>
        {publicPage ? (
          <M3eIconButton slot="leading" aria-label="Back to FileLink" onClick={onHome}>
            <M3eIcon name="arrow_back" />
          </M3eIconButton>
        ) : null}
        <span slot="title">FileLink</span>
        {session && publicPage ? (
          <M3eButton slot="trailing" onClick={onHome}>My files</M3eButton>
        ) : null}
        {session ? (
          <M3eIconButton slot="trailing" aria-label="Account menu">
            <M3eMenuTrigger for={menuId}>
              {profile?.avatar_path ? (
                <ProfileAvatar src={profilePhotoUrl(profile.avatar_path)} alt="Profile photo" />
              ) : (
                <M3eIcon name="account_circle" />
              )}
            </M3eMenuTrigger>
          </M3eIconButton>
        ) : publicPage ? (
          <M3eButton slot="trailing" onClick={onSignIn || onHome}>Sign in</M3eButton>
        ) : null}
      </M3eAppBar>
      {session ? (
        <M3eMenu id={menuId}>
          {profile ? (
            <M3eMenuItem disabled>
              {profile.display_name} · @{profile.username}
              <span slot="supporting-text">{session.user.email}</span>
            </M3eMenuItem>
          ) : (
            <M3eMenuItem disabled>{session.user.email}</M3eMenuItem>
          )}
          {profile && onProfile ? (
            <M3eMenuItem onClick={onProfile}>
              <M3eIcon slot="icon" name="account_circle" />
              Your profile
            </M3eMenuItem>
          ) : null}
          <M3eMenuGap />
          <M3eMenuItem onClick={onSignOut}>
            <M3eIcon slot="icon" name="logout" />
            Sign out
          </M3eMenuItem>
        </M3eMenu>
      ) : null}
    </>
  );
}


function AuthPage({ onSignedIn }) {
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }
    if (mode !== "recover" && password.length < 6) {
      setError("Your password must be at least 6 characters.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: getSiteUrl() },
        });
        if (authError) throw authError;
        if (data.session) {
          setMessage("Your account is ready.");
        } else {
          setMessage("Account created. Check your email and confirm your address before signing in.");
        }
      } else if (mode === "recover") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          { redirectTo: getSiteUrl() },
        );
        if (authError) throw authError;
        setMessage("Password reset instructions have been sent to your email address.");
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
        onSignedIn?.();
      }
    } catch (authError) {
      setError(authError.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const isRecover = mode === "recover";
  const isSignup = mode === "signup";

  return (
    <>
      <AppHeader onHome={() => { window.location.hash = ""; }} />
      <M3eContentPane>
        <M3eCard>
          <M3eHeading slot="header" variant="headline" size="medium" level="1">
            {isRecover ? "Reset your password" : isSignup ? "Create your account" : "Sign in"}
          </M3eHeading>
          <p slot="header">
            {isRecover
              ? "We'll email you a link to choose a new password."
              : "Upload files and share them with a link."}
          </p>
          {error ? <DismissibleAlert severity="error">{error}</DismissibleAlert> : null}
          {message ? <DismissibleAlert severity="success">{message}</DismissibleAlert> : null}
          <form onSubmit={submit}>
            <M3eTextField
              label="Email address"
              type="email"
              autocomplete="email"
              value={email}
              onInput={(event) => setEmail(event.currentTarget.value)}
              required
            />
            {!isRecover ? (
              <M3eTextField
                label="Password"
                type="password"
                autocomplete={isSignup ? "new-password" : "current-password"}
                password-toggle
                value={password}
                onInput={(event) => setPassword(event.currentTarget.value)}
                required
              />
            ) : null}
            <M3eButton type="submit" variant="filled" disabled={busy}>
              {busy
                ? "Please wait…"
                : isRecover
                  ? "Send reset link"
                  : isSignup
                    ? "Create account"
                    : "Sign in"}
            </M3eButton>
          </form>
          <M3eDivider />
          {isRecover ? (
            <M3eButton onClick={() => { setMode("signin"); setMessage(""); setError(""); }}>
              Back to sign in
            </M3eButton>
          ) : (
            <>
              <M3eButton onClick={() => {
                setMode(isSignup ? "signin" : "signup");
                setMessage("");
                setError("");
              }}>
                {isSignup ? "Already have an account? Sign in" : "Create an account"}
              </M3eButton>
              {!isSignup ? (
                <M3eButton onClick={() => { setMode("recover"); setMessage(""); setError(""); }}>
                  Forgot password?
                </M3eButton>
              ) : null}
            </>
          )}
        </M3eCard>
      </M3eContentPane>
    </>
  );
}

function PasswordRecoveryDialog({ open, onClose }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("Your password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setPassword("");
    setConfirm("");
    onClose();
  }

  return (
    <M3eDialog open={open} dismissible onCancel={onClose} onClosed={onClose}>
      <span slot="header">Choose a new password</span>
      <form onSubmit={submit}>
        {error ? <DismissibleAlert severity="error">{error}</DismissibleAlert> : null}
        <M3eTextField
          label="New password"
          type="password"
          autocomplete="new-password"
          password-toggle
          value={password}
          onInput={(event) => setPassword(event.currentTarget.value)}
          required
        />
        <M3eTextField
          label="Confirm new password"
          type="password"
          autocomplete="new-password"
          password-toggle
          value={confirm}
          onInput={(event) => setConfirm(event.currentTarget.value)}
          required
        />
        <div slot="actions" end>
          <M3eButton onClick={onClose} disabled={busy}>Cancel</M3eButton>
          <M3eButton type="submit" variant="filled" disabled={busy}>
            {busy ? "Saving…" : "Save password"}
          </M3eButton>
        </div>
      </form>
    </M3eDialog>
  );
}

function Dashboard({ session, profile, onProfile, onSignOut }) {
  const inputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [settingsTarget, setSettingsTarget] = useState(null);
  const [settingsDraft, setSettingsDraft] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);

  async function loadFiles() {
    setLoading(true);
    setError("");
    const { data, error: queryError } = await supabase
      .from("files")
      .select("id, share_id, filename, mime_type, size_bytes, created_at, storage_path, is_private, comments_enabled")
      .order("created_at", { ascending: false });
    if (queryError) {
      setError(queryError.message);
      setFiles([]);
    } else {
      setFiles(data || []);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadFiles();
  }, [session.user.id]);

  function openFileSettings(file) {
    setSettingsTarget(file);
    setSettingsDraft({
      is_private: Boolean(file.is_private),
      comments_enabled: file.comments_enabled !== false,
    });
  }

  async function saveFileSettings() {
    if (!settingsTarget || !settingsDraft || savingSettings) return;
    setSavingSettings(true);
    setError("");
    setNotice("");

    try {
      const response = await fetchWithSessionRefresh(SUPABASE_URL + "/functions/v1/manage-file", {
        method: "POST",
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: "Bearer " + session.access_token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          share_id: settingsTarget.share_id,
          is_private: settingsDraft.is_private,
          comments_enabled: settingsDraft.comments_enabled,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Unable to save file settings.");
      }

      const privacyChanged = Boolean(settingsTarget.is_private) !== settingsDraft.is_private;
      const commentsChanged = (settingsTarget.comments_enabled !== false) !== settingsDraft.comments_enabled;
      setSettingsTarget(null);
      setSettingsDraft(null);
      await loadFiles();

      if (privacyChanged && settingsDraft.is_private) {
        setNotice("File is now private. Previously shared file URLs have been invalidated.");
      } else if (privacyChanged) {
        setNotice("File is public again. Anyone with its FileLink can open it.");
      } else if (commentsChanged) {
        setNotice(settingsDraft.comments_enabled ? "Comments are now enabled." : "Comments are now disabled.");
      } else {
        setNotice("File settings saved.");
      }
    } catch (saveError) {
      setError(saveError.message || "Unable to save file settings.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function uploadFiles(selectedFiles) {
    if (!selectedFiles.length) return;
    setNotice("");
    setError("");
    setUploading(true);

    const failures = [];
    let uploadedCount = 0;

    for (const file of selectedFiles) {
      setUploadStatus("Uploading " + file.name);
      if (file.size > MAX_FILE_SIZE) {
        failures.push(file.name + " is larger than the 50 MiB limit.");
        continue;
      }

      const storagePath =
        session.user.id + "/" + crypto.randomUUID() + "/" + safeStorageName(file.name);
      const mimeType = file.type || "application/octet-stream";

      const { error: storageError } = await supabase.storage
        .from(BUCKET)
        .upload(storagePath, file, {
          cacheControl: "3600",
          upsert: false,
          contentType: mimeType,
        });

      if (storageError) {
        failures.push(file.name + ": " + storageError.message);
        continue;
      }

      const { error: insertError } = await supabase.from("files").insert({
        owner_id: session.user.id,
        filename: file.name,
        storage_path: storagePath,
        mime_type: mimeType,
        size_bytes: file.size,
      });

      if (insertError) {
        await supabase.storage.from(BUCKET).remove([storagePath]);
        failures.push(file.name + ": " + insertError.message);
        continue;
      }
      uploadedCount += 1;
    }

    setUploading(false);
    setUploadStatus("");
    await loadFiles();

    if (failures.length) {
      setError(failures.join(" "));
      if (uploadedCount) setNotice(uploadedCount + " file(s) uploaded successfully.");
    } else {
      setNotice(uploadedCount + (uploadedCount === 1 ? " file uploaded successfully." : " files uploaded successfully."));
    }
  }

  function onInputChange(event) {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    uploadFiles(selected);
  }

  function onDrop(event) {
    event.preventDefault();
    if (uploading) return;
    uploadFiles(Array.from(event.dataTransfer.files || []));
  }

  async function copyLink(file) {
    try {
      await navigator.clipboard.writeText(shareUrl(file.share_id));
      setNotice("Link copied for " + file.filename + ".");
      setError("");
    } catch {
      setError("Clipboard access was blocked by your browser. Open the file page and copy its address.");
    }
  }

  async function deleteFile() {
    if (!deleteTarget) return;
    setError("");
    const target = deleteTarget;
    const { error: storageError } = await supabase.storage.from(BUCKET).remove([target.storage_path]);
    if (storageError) {
      setError("The file could not be deleted from storage: " + storageError.message);
      setDeleteTarget(null);
      return;
    }

    const { error: deleteError } = await supabase.from("files").delete().eq("id", target.id);
    if (deleteError) {
      setError("The stored file was removed, but its record could not be deleted: " + deleteError.message);
    } else {
      setNotice(target.filename + " was deleted.");
    }
    setDeleteTarget(null);
    await loadFiles();
  }

  return (
    <>
      <AppHeader
        session={session}
        profile={profile}
        onProfile={onProfile}
        onSignOut={onSignOut}
        onHome={() => { window.location.hash = ""; }}
      />
      <M3eContentPane>
        <M3eHeading variant="headline" size="large" level="1">Your files</M3eHeading>
        <p>Upload a file and share its unique link with anyone.</p>

        {notice ? <DismissibleAlert severity="success" onClose={() => setNotice("")}>{notice}</DismissibleAlert> : null}
        {error ? <DismissibleAlert severity="error" onClose={() => setError("")}>{error}</DismissibleAlert> : null}

        <M3eCard>
          <M3eHeading slot="header" variant="title" size="large" level="2">Upload files</M3eHeading>
          <p slot="header">Any file type. Up to 50 MiB per file. You can also drag files here.</p>
          {uploading ? (
            <>
              <p>{uploadStatus}</p>
              <M3eLinearProgressIndicator mode="indeterminate" />
            </>
          ) : null}
          <input ref={inputRef} type="file" multiple hidden onChange={onInputChange} />
          <M3eButton variant="filled" onClick={() => inputRef.current?.click()} disabled={uploading}>
            <M3eIcon slot="icon" name="cloud_upload" />
            Select files
          </M3eButton>
        </M3eCard>

        <M3eHeading variant="title" size="large" level="2">Uploaded files</M3eHeading>
        <M3eButton onClick={loadFiles} disabled={loading || uploading}>Refresh</M3eButton>

        {loading ? (
          <M3eCircularProgressIndicator indeterminate aria-label="Loading files" />
        ) : files.length === 0 ? (
          <M3eCallout>
            <M3eIcon slot="icon" name="insert_drive_file" />
            You haven't uploaded any files yet.
          </M3eCallout>
        ) : (
          <M3eList>
            {files.map((file) => (
              <M3eListItem key={file.id}>
                <M3eIcon slot="leading" name={
                  file.mime_type?.startsWith("image/") ? "image" :
                  file.mime_type === "application/pdf" ? "picture_as_pdf" :
                  file.mime_type?.startsWith("audio/") ? "audio_file" :
                  file.mime_type?.startsWith("video/") ? "video_file" : "insert_drive_file"
                } />
                <span slot="overline">{formatBytes(file.size_bytes)} · {formatDate(file.created_at)}</span>
                <M3eButton href={"#/file/" + file.share_id}>{file.filename}</M3eButton>
                <span slot="supporting-text">
                  {file.is_private ? "Private" : "Anyone with link"} · {file.comments_enabled === false ? "Comments off" : "Comments on"}
                </span>
                <span slot="trailing">
                  <M3eIconButton aria-label={"Settings for " + file.filename} title="File settings" onClick={() => openFileSettings(file)}>
                    <M3eIcon name="settings" />
                  </M3eIconButton>
                  <M3eIconButton aria-label={"Copy link for " + file.filename} title="Copy link" onClick={() => copyLink(file)}>
                    <M3eIcon name="content_copy" />
                  </M3eIconButton>
                  <M3eIconButton aria-label={"Delete " + file.filename} title="Delete file" onClick={() => setDeleteTarget(file)}>
                    <M3eIcon name="delete" />
                  </M3eIconButton>
                </span>
              </M3eListItem>
            ))}
          </M3eList>
        )}

        <p>
          Public files can be opened by anyone with their link. Private files can only be opened by you.
          Your dashboard and file list remain private.
        </p>
      </M3eContentPane>

      <M3eDialog
        open={Boolean(settingsTarget)}
        dismissible
        onCancel={() => !savingSettings && setSettingsTarget(null)}
        onClosed={() => !savingSettings && setSettingsTarget(null)}
      >
        <span slot="header">File settings</span>
        {settingsTarget && settingsDraft ? (
          <>
            <p>{settingsTarget.filename}</p>
            <label>
              <M3eSwitch
                checked={settingsDraft.is_private}
                onChange={(event) => setSettingsDraft((current) => ({
                  ...current,
                  is_private: event.currentTarget.checked,
                }))}
                disabled={savingSettings}
              />
              Private file
            </label>
            <p>Only you can open this file. Its public share link and previously issued file URLs will stop working.</p>
            <M3eDivider />
            <label>
              <M3eSwitch
                checked={settingsDraft.comments_enabled}
                onChange={(event) => setSettingsDraft((current) => ({
                  ...current,
                  comments_enabled: event.currentTarget.checked,
                }))}
                disabled={savingSettings}
              />
              Allow comments
            </label>
            <p>When turned off, visitors cannot post new comments. Existing comments remain visible.</p>
          </>
        ) : null}
        <div slot="actions" end>
          <M3eButton onClick={() => setSettingsTarget(null)} disabled={savingSettings}>Cancel</M3eButton>
          <M3eButton variant="filled" onClick={saveFileSettings} disabled={savingSettings || !settingsDraft}>
            {savingSettings ? "Saving…" : "Save"}
          </M3eButton>
        </div>
      </M3eDialog>

      <M3eDialog open={Boolean(deleteTarget)} dismissible onCancel={() => setDeleteTarget(null)} onClosed={() => setDeleteTarget(null)}>
        <span slot="header">Delete file?</span>
        <p>{deleteTarget ? "Are you sure you want to permanently delete " + deleteTarget.filename + "?" : ""}</p>
        <div slot="actions" end>
          <M3eButton onClick={() => setDeleteTarget(null)}>Cancel</M3eButton>
          <M3eButton variant="filled" onClick={deleteFile}>Delete</M3eButton>
        </div>
      </M3eDialog>
    </>
  );
}

function PublicFilePage({ shareId, session, profile, onProfile }) {
  const [file, setFile] = useState(null);
  const [previewText, setPreviewText] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [comments, setComments] = useState([]);
  const [commentCount, setCommentCount] = useState(0);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentBody, setCommentBody] = useState("");
  const [replyTarget, setReplyTarget] = useState(null);
  const [replyBody, setReplyBody] = useState("");
  const [commentError, setCommentError] = useState("");
  const [postingComment, setPostingComment] = useState(false);
  const [commentToDelete, setCommentToDelete] = useState(null);
  const [deletingComment, setDeletingComment] = useState(false);

  const commentsEndpoint = SUPABASE_URL + "/functions/v1/file-comments";

  function getCommentsHeaders(includeJson = false) {
    const headers = { apikey: SUPABASE_PUBLISHABLE_KEY };
    if (session?.access_token) {
      headers.Authorization = "Bearer " + session.access_token;
    }
    if (includeJson) headers["Content-Type"] = "application/json";
    return headers;
  }

  async function refreshComments() {
    setCommentsLoading(true);
    setCommentError("");
    try {
      const response = await fetch(
        commentsEndpoint + "?share_id=" + encodeURIComponent(shareId),
        { headers: getCommentsHeaders() },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Unable to load comments.");
      }
      setComments(payload.comments || []);
      setCommentCount(Number(payload.comment_count ?? payload.comments?.length ?? 0));
    } catch (loadError) {
      setCommentError(loadError.message || "Unable to load comments.");
    } finally {
      setCommentsLoading(false);
    }
  }

  useEffect(() => {
    refreshComments();
  }, [shareId, session?.access_token]);

  const commentThreads = useMemo(() => {
    const nodes = new Map(
      comments.map((comment) => [comment.id, { ...comment, replies: [] }]),
    );
    const roots = [];
    for (const comment of nodes.values()) {
      const parent = comment.parent_comment_id
        ? nodes.get(comment.parent_comment_id)
        : null;
      if (parent) {
        parent.replies.push(comment);
      } else {
        roots.push(comment);
      }
    }
    return roots;
  }, [comments]);

  async function submitComment(event, parentCommentId = null) {
    event.preventDefault();
    const isReply = Boolean(parentCommentId);
    const body = (isReply ? replyBody : commentBody).trim();
    if (!session || !body || postingComment) return;

    setPostingComment(true);
    setCommentError("");
    try {
      const response = await fetchWithSessionRefresh(
        commentsEndpoint + "?share_id=" + encodeURIComponent(shareId),
        {
          method: "POST",
          headers: getCommentsHeaders(true),
          body: JSON.stringify({ body, parent_comment_id: parentCommentId }),
        },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || (isReply ? "Unable to post your reply." : "Unable to post your comment."));
      }
      if (isReply) {
        setReplyBody("");
        setReplyTarget(null);
      } else {
        setCommentBody("");
      }
      await refreshComments();
    } catch (postError) {
      setCommentError(postError.message || (isReply ? "Unable to post your reply." : "Unable to post your comment."));
    } finally {
      setPostingComment(false);
    }
  }

  async function confirmDeleteComment() {
    if (!commentToDelete || deletingComment) return;
    setDeletingComment(true);
    setCommentError("");
    try {
      const response = await fetchWithSessionRefresh(
        commentsEndpoint + "?share_id=" + encodeURIComponent(shareId),
        {
          method: "DELETE",
          headers: getCommentsHeaders(true),
          body: JSON.stringify({ comment_id: commentToDelete.id }),
        },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Unable to delete this comment.");
      }
      setCommentToDelete(null);
      await refreshComments();
    } catch (deleteError) {
      setCommentError(deleteError.message || "Unable to delete this comment.");
    } finally {
      setDeletingComment(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function loadFile() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(
          SUPABASE_URL + "/functions/v1/get-public-file?share_id=" + encodeURIComponent(shareId),
          {
            headers: {
              apikey: SUPABASE_PUBLISHABLE_KEY,
              ...(session?.access_token ? { Authorization: "Bearer " + session.access_token } : {}),
            },
          },
        );
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(payload.error || (response.status === 404 ? "This file does not exist or has been deleted." : "Unable to load this file."));
        }
        if (!cancelled) setFile(payload.file);
      } catch (loadError) {
        if (!cancelled) setError(loadError.message || "Unable to load this file.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadFile();
    return () => { cancelled = true; };
  }, [shareId, session?.access_token]);

  const fileUrl = useMemo(() => file?.file_url || "", [file]);

  const downloadUrl = useMemo(() => {
    if (!fileUrl || !file) return "";
    const url = new URL(fileUrl);
    url.searchParams.set("download", file.filename);
    return url.toString();
  }, [fileUrl, file]);

  const mimeType = file?.mime_type || "application/octet-stream";
  const canShowText =
    file &&
    (mimeType.startsWith("text/") || mimeType === "application/json") &&
    mimeType !== "text/html" &&
    mimeType !== "image/svg+xml" &&
    file.size_bytes <= TEXT_PREVIEW_LIMIT;

  useEffect(() => {
    let cancelled = false;
    async function loadText() {
      if (!canShowText || !fileUrl) {
        setPreviewText("");
        return;
      }
      try {
        const response = await fetch(fileUrl);
        if (!response.ok) throw new Error("Preview unavailable");
        const value = await response.text();
        if (!cancelled) setPreviewText(value);
      } catch {
        if (!cancelled) setPreviewText("");
      }
    }
    loadText();
    return () => { cancelled = true; };
  }, [canShowText, fileUrl]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      setError("Clipboard access was blocked by your browser.");
    }
  }


  function previewContent() {
    if (mimeType.startsWith("image/") && mimeType !== "image/svg+xml") {
      return <img src={fileUrl} alt={file.filename} width="100%" />;
    }
    if (mimeType === "application/pdf") {
      return <iframe title={file.filename} src={fileUrl} width="100%" height="720" />;
    }
    if (mimeType.startsWith("video/")) {
      return <video src={fileUrl} controls width="100%" />;
    }
    if (mimeType.startsWith("audio/")) {
      return <audio src={fileUrl} controls />;
    }
    if (canShowText && previewText) {
      return <pre>{previewText}</pre>;
    }
    return (
      <M3eCallout>
        <M3eIcon slot="icon" name="insert_drive_file" />
        Preview isn't available for this file type. You can download the original file.
      </M3eCallout>
    );
  }

  function renderComment(comment) {
    return (
      <M3eList key={comment.id}>
        <M3eListItem>
          <span slot="leading">
            <ProfileAvatar src={comment.avatar_url || undefined}>
              {(comment.display_name || comment.username || "U").slice(0, 1).toUpperCase()}
            </ProfileAvatar>
          </span>
          <span slot="overline">
            {comment.display_name || comment.author_label}
            {comment.username ? " · @" + comment.username : ""}
          </span>
          {comment.body}
          <span slot="supporting-text">
            {formatDate(comment.created_at)}
            {comment.author_label === "File owner" ? " · File owner" : ""}
          </span>
          <span slot="trailing">
            {file.comments_enabled !== false ? (
              <M3eButton onClick={() => {
                if (!session) {
                  window.location.hash = "/signin?return=" + encodeURIComponent("/file/" + shareId);
                  return;
                }
                setReplyTarget(comment.id);
                setReplyBody("");
              }}>Reply</M3eButton>
            ) : null}
            {comment.can_delete ? (
              <M3eIconButton aria-label="Delete comment" title="Delete comment" onClick={() => setCommentToDelete(comment)}>
                <M3eIcon name="delete" />
              </M3eIconButton>
            ) : null}
          </span>
        </M3eListItem>
        {replyTarget === comment.id && session ? (
          <form onSubmit={(event) => submitComment(event, comment.id)}>
            <M3eTextarea
              label={"Reply to " + (comment.display_name || comment.username || "comment")}
              placeholder="Write a reply…"
              value={replyBody}
              rows={2}
              maxlength={3000}
              onInput={(event) => setReplyBody(event.currentTarget.value.slice(0, 3000))}
            />
            <M3eButton type="submit" variant="filled" disabled={!replyBody.trim() || postingComment}>
              {postingComment ? "Posting…" : "Post reply"}
            </M3eButton>
            <M3eButton disabled={postingComment} onClick={() => {
              setReplyTarget(null);
              setReplyBody("");
            }}>Cancel</M3eButton>
          </form>
        ) : null}
        {comment.replies.length > 0 ? (
          <M3eList>
            {comment.replies.map((reply) => renderComment(reply))}
          </M3eList>
        ) : null}
      </M3eList>
    );
  }

  return (
    <>
      <AppHeader
        session={session}
        profile={profile}
        onProfile={onProfile}
        publicPage
        onHome={() => { window.location.hash = ""; }}
        onSignIn={() => {
          window.location.hash = "/signin?return=" + encodeURIComponent("/file/" + shareId);
        }}
        onSignOut={() => supabase.auth.signOut()}
      />
      <M3eContentPane>
        {loading ? (
          <M3eCircularProgressIndicator indeterminate aria-label="Loading file" />
        ) : error ? (
          <>
            <DismissibleAlert severity="error">{error}</DismissibleAlert>
            <M3eButton onClick={() => { window.location.hash = ""; }}>Go to FileLink</M3eButton>
          </>
        ) : file ? (
          <>
            <M3eHeading variant="headline" size="large" level="1">{file.filename}</M3eHeading>
            <p>{formatBytes(file.size_bytes)} · {mimeType} · Uploaded {formatDate(file.created_at)}</p>

            <M3eList>
              <M3eListItem>
                <span slot="leading">
                  <ProfileAvatar src={file.uploader?.avatar_url || undefined}>
                    {(file.uploader?.display_name || file.uploader?.username || "U").slice(0, 1).toUpperCase()}
                  </ProfileAvatar>
                </span>
                <span slot="overline">Uploaded by</span>
                {file.uploader ? (
                  <M3eButton onClick={() => {
                    window.location.hash = "/user/" + encodeURIComponent(file.uploader.username);
                  }}>{file.uploader.display_name} · @{file.uploader.username}</M3eButton>
                ) : "FileLink member"}
              </M3eListItem>
            </M3eList>

            <M3eButton variant="filled" href={downloadUrl}>
              <M3eIcon slot="icon" name="download" />
              Download
            </M3eButton>
            <M3eButton onClick={copyLink}>
              <M3eIcon slot="icon" name="content_copy" />
              Copy link
            </M3eButton>

            {error ? <DismissibleAlert severity="error" onClose={() => setError("")}>{error}</DismissibleAlert> : null}
            <M3eCard>{previewContent()}</M3eCard>

            <M3eCard>
              <M3eHeading variant="title" size="large" level="2">Comments ({commentCount})</M3eHeading>
              <p>Discuss this file. Commenters' email addresses are never shown.</p>

              {commentError ? (
                <DismissibleAlert severity="error" onClose={() => setCommentError("")}>{commentError}</DismissibleAlert>
              ) : null}

              {file.comments_enabled === false ? (
                <p>Comments are turned off by the file owner. Existing comments remain visible.</p>
              ) : session ? (
                <form onSubmit={(event) => submitComment(event)}>
                  <M3eTextarea
                    label="Write a comment"
                    placeholder="Write a comment…"
                    value={commentBody}
                    rows={2}
                    maxlength={3000}
                    onInput={(event) => setCommentBody(event.currentTarget.value.slice(0, 3000))}
                    required
                  />
                  <M3eButton type="submit" variant="filled" disabled={!commentBody.trim() || postingComment}>
                    {postingComment ? "Posting…" : "Post comment"}
                  </M3eButton>
                </form>
              ) : (
                <M3eButton href={"#/signin?return=" + encodeURIComponent("/file/" + shareId)}>Sign in to comment</M3eButton>
              )}

              <M3eDivider />
              {commentsLoading ? (
                <M3eCircularProgressIndicator indeterminate aria-label="Loading comments" />
              ) : commentThreads.length === 0 ? (
                <p>No comments yet.</p>
              ) : (
                <M3eList>
                  {commentThreads.map((comment) => renderComment(comment))}
                </M3eList>
              )}
            </M3eCard>

            <p>
              {file.is_private
                ? "Private file. Only the owner can access it."
                : "Shared with FileLink. Anyone with this link can access this file."}
            </p>
          </>
        ) : null}
      </M3eContentPane>

      <M3eDialog
        open={Boolean(commentToDelete)}
        dismissible
        onCancel={() => !deletingComment && setCommentToDelete(null)}
        onClosed={() => !deletingComment && setCommentToDelete(null)}
      >
        <span slot="header">Delete comment?</span>
        <p>This comment will be permanently removed.</p>
        <div slot="actions" end>
          <M3eButton onClick={() => setCommentToDelete(null)} disabled={deletingComment}>Cancel</M3eButton>
          <M3eButton variant="filled" onClick={confirmDeleteComment} disabled={deletingComment}>
            {deletingComment ? "Deleting…" : "Delete"}
          </M3eButton>
        </div>
      </M3eDialog>
    </>
  );
}


function ProfilePage({ session, profile, required, returnTo, onSaved, onSignOut }) {
  const [displayName, setDisplayName] = useState(profile?.display_name || "");
  const [username, setUsername] = useState(profile?.username || "");
  const [bio, setBio] = useState(profile?.bio || "");
  const [photoFile, setPhotoFile] = useState(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [photoPreview, setPhotoPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cleanupWarning, setCleanupWarning] = useState("");

  useEffect(() => {
    if (photoFile) {
      const objectUrl = URL.createObjectURL(photoFile);
      setPhotoPreview(objectUrl);
      return () => URL.revokeObjectURL(objectUrl);
    }
    setPhotoPreview(!removePhoto && profile?.avatar_path ? profilePhotoUrl(profile.avatar_path) : "");
  }, [photoFile, profile?.avatar_path, removePhoto]);

  function choosePhoto(event) {
    const selected = event.target.files?.[0] || null;
    event.target.value = "";
    if (!selected) return;
    const supportedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!supportedTypes.includes(selected.type)) {
      setError("Choose a JPG, PNG, WebP, or GIF image.");
      return;
    }
    if (selected.size > 2 * 1024 * 1024) {
      setError("Profile photos must be 2 MiB or smaller.");
      return;
    }
    setError("");
    setCleanupWarning("");
    setRemovePhoto(false);
    setPhotoFile(selected);
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setCleanupWarning("");

    const cleanName = displayName.trim();
    const cleanUsername = username.trim().toLowerCase();
    const cleanBio = bio.trim();

    if (!cleanName || cleanName.length > 40) {
      setError("Your display name must be between 1 and 40 characters.");
      return;
    }
    if (!profile && !/^[a-z0-9_]{3,24}$/.test(cleanUsername)) {
      setError("Your username must be 3–24 characters and use only lowercase letters, numbers, and underscores.");
      return;
    }
    if (cleanBio.length > 240) {
      setError("Your bio must be 240 characters or fewer.");
      return;
    }

    setBusy(true);
    try {
      const formData = new FormData();
      formData.set("display_name", cleanName);
      formData.set("bio", cleanBio);
      if (!profile) formData.set("username", cleanUsername);
      if (photoFile) formData.set("avatar", photoFile, photoFile.name);
      if (removePhoto) formData.set("remove_avatar", "true");

      const response = await fetchWithSessionRefresh(
        SUPABASE_URL + "/functions/v1/manage-profile",
        {
          method: "POST",
          headers: {
            apikey: SUPABASE_PUBLISHABLE_KEY,
            Authorization: "Bearer " + session.access_token,
          },
          body: formData,
        },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (payload.code === "USERNAME_TAKEN") {
          throw new Error("That username is already taken. Please choose another.");
        }
        throw new Error(payload.error || "Unable to save your profile.");
      }

      const pendingCount = Number(payload.cleanup?.pending_count || 0);
      if (pendingCount > 0) {
        setCleanupWarning(
          "Your profile was saved, but " + pendingCount +
          " old profile photo(s) could not be removed from Storage. Save again to retry cleanup.",
        );
        return;
      }

      onSaved?.(payload.profile);
      setPhotoFile(null);
      setRemovePhoto(false);
      window.location.hash = returnTo && returnTo !== "/" ? returnTo : "";
    } catch (saveError) {
      setError(saveError.message || "Unable to save your profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <AppHeader
        session={session}
        profile={profile}
        onSignOut={onSignOut}
        onHome={() => {
          if (!required) window.location.hash = returnTo && returnTo !== "/" ? returnTo : "";
        }}
      />
      <M3eContentPane>
        <M3eCard>
          <M3eHeading slot="header" variant="headline" size="medium" level="1">
            {required ? "Create your FileLink profile" : "Your profile"}
          </M3eHeading>
          <p slot="header">
            {required
              ? "Before using FileLink, set up your public profile. You can change your display name, bio, and photo later."
              : "Your profile is visible to people who visit your FileLink profile or see your comments."}
          </p>

          {error ? <DismissibleAlert severity="error">{error}</DismissibleAlert> : null}
          {cleanupWarning ? <DismissibleAlert severity="warning">{cleanupWarning}</DismissibleAlert> : null}

          <form onSubmit={submit}>
            <ProfileAvatar src={photoPreview || undefined} alt="Profile photo preview">
              {(displayName || username || "U").slice(0, 1).toUpperCase()}
            </ProfileAvatar>
            <label>
              <M3eButton disabled={busy}>
                <M3eIcon slot="icon" name="cloud_upload" />
                {photoFile || photoPreview ? "Change photo" : "Add profile photo"}
              </M3eButton>
              <input
                hidden
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={choosePhoto}
              />
            </label>
            {profile?.avatar_path || photoFile ? (
              <M3eButton disabled={busy} onClick={() => {
                setPhotoFile(null);
                setRemovePhoto(true);
                setCleanupWarning("");
              }}>Remove photo</M3eButton>
            ) : null}
            <p>JPG, PNG, WebP, or GIF · 2 MiB maximum</p>

            <M3eTextField
              label="Display name"
              value={displayName}
              maxlength={40}
              onInput={(event) => setDisplayName(event.currentTarget.value.slice(0, 40))}
              required
              autocomplete="name"
            />
            <M3eTextField
              label="Username"
              value={username}
              maxlength={24}
              onInput={(event) => setUsername(event.currentTarget.value.toLowerCase().slice(0, 24))}
              required
              disabled={Boolean(profile)}
              autocomplete="username"
              spellcheck="false"
              hint-text={profile
                ? "Usernames cannot be changed after profile creation."
                : "3–24 characters. Lowercase letters, numbers, and underscores only."}
            />
            <M3eTextarea
              label="Bio"
              value={bio}
              rows={3}
              maxlength={240}
              onInput={(event) => setBio(event.currentTarget.value.slice(0, 240))}
              hint-text={bio.length + "/240"}
            />
            <p>Signed in as {session.user.email}</p>
            <M3eButton type="submit" variant="filled" disabled={busy}>
              {busy ? "Saving…" : cleanupWarning ? "Retry cleanup" : required ? "Create profile" : "Save profile"}
            </M3eButton>
          </form>
        </M3eCard>
      </M3eContentPane>
    </>
  );
}

function PublicProfilePage({ username, session, profile, onProfile }) {
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      setLoading(true);
      setError("");
      const { data, error: queryError } = await supabase
        .from("profiles")
        .select("id, username, display_name, bio, avatar_path, created_at")
        .eq("username", username.toLowerCase())
        .maybeSingle();
      if (!active) return;
      if (queryError) {
        setError(queryError.message || "Unable to load this profile.");
      } else {
        setUserProfile(data || null);
      }
      setLoading(false);
    }
    loadProfile();
    return () => { active = false; };
  }, [username]);

  return (
    <>
      <AppHeader
        session={session}
        profile={profile}
        onProfile={onProfile}
        publicPage
        onHome={() => { window.location.hash = ""; }}
      />
      <M3eContentPane>
        {loading ? (
          <M3eCircularProgressIndicator indeterminate aria-label="Loading profile" />
        ) : error ? (
          <DismissibleAlert severity="error">{error}</DismissibleAlert>
        ) : !userProfile ? (
          <DismissibleAlert severity="info">This FileLink profile could not be found.</DismissibleAlert>
        ) : (
          <M3eCard>
            <ProfileAvatar src={profilePhotoUrl(userProfile.avatar_path) || undefined} alt={userProfile.display_name}>
              {(userProfile.display_name || userProfile.username).slice(0, 1).toUpperCase()}
            </ProfileAvatar>
            <M3eHeading variant="headline" size="medium" level="1">{userProfile.display_name}</M3eHeading>
            <p>@{userProfile.username}</p>
            <p>{userProfile.bio || "This user hasn't added a bio yet."}</p>
            <p>Member since {formatDate(userProfile.created_at)}</p>
          </M3eCard>
        )}
      </M3eContentPane>
    </>
  );
}

function AppContent() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [hash, setHash] = useState(window.location.hash);
  const [profileState, setProfileState] = useState({
    userId: null,
    loading: false,
    data: null,
    error: "",
  });
  const [profileReload, setProfileReload] = useState(0);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) {
        setSession(data.session || null);
        setAuthReady(true);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession || null);
      if (event === "PASSWORD_RECOVERY") setRecoveryOpen(true);
    });

    const onHashChange = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onHashChange);

    return () => {
      active = false;
      subscription.unsubscribe();
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);

  useEffect(() => {
    const userId = session?.user?.id || null;
    if (!userId) {
      setProfileState({ userId: null, loading: false, data: null, error: "" });
      return;
    }

    let active = true;
    setProfileState({ userId, loading: true, data: null, error: "" });
    supabase
      .from("profiles")
      .select("id, username, display_name, bio, avatar_path, created_at, updated_at")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        setProfileState({
          userId,
          loading: false,
          data: data || null,
          error: error?.message || "",
        });
      })
      .catch((error) => {
        if (!active) return;
        setProfileState({
          userId,
          loading: false,
          data: null,
          error: error?.message || "Unable to load your profile.",
        });
      });

    return () => { active = false; };
  }, [session?.user?.id, profileReload]);

  async function signOut() {
    await supabase.auth.signOut();
    setProfileState({ userId: null, loading: false, data: null, error: "" });
    window.location.hash = "";
  }

  function goToProfile() {
    const current = window.location.hash.slice(1) || "/";
    const currentProfile = current.match(/^\/profile\?return=([^&]+)/i);
    let returnPath = current;
    if (currentProfile) {
      try { returnPath = decodeURIComponent(currentProfile[1]); } catch { returnPath = "/"; }
    }
    window.location.hash = "/profile?return=" + encodeURIComponent(returnPath);
  }

  const fileMatch = hash.match(/^#\/file\/([^/?#]+)/i);
  const shareId = fileMatch ? fileMatch[1] : null;
  const profileMatch = hash.match(/^#\/profile(?:\?return=([^&]+))?/i);
  const userMatch = hash.match(/^#\/user\/([^/?#]+)/i);
  const signInMatch = hash.match(/^#\/signin\?return=([^&]+)/i);
  const currentProfile =
    session && profileState.userId === session.user.id ? profileState.data : null;

  if (!authReady) {
    return (
      <M3eCircularProgressIndicator indeterminate aria-label="Loading" />
    );
  }

  if (session && (
    profileState.userId !== session.user.id ||
    profileState.loading
  )) {
    return (
      <M3eCircularProgressIndicator indeterminate aria-label="Loading" />
    );
  }

  if (session && profileState.error) {
    return (
      <>
        <AppHeader session={session} onSignOut={signOut} onHome={() => { window.location.hash = ""; }} />
        <M3eContentPane>
          <DismissibleAlert severity="error">Unable to check your FileLink profile: {profileState.error}</DismissibleAlert>
          <M3eButton variant="filled" onClick={() => setProfileReload((value) => value + 1)}>Retry</M3eButton>
        </M3eContentPane>
      </>
    );
  }

  if (session && !currentProfile) {
    let returnTo = hash ? hash.slice(1) : "/";
    if (profileMatch && profileMatch[1]) {
      try { returnTo = decodeURIComponent(profileMatch[1]); } catch { returnTo = "/"; }
    }
    return (
      <ProfilePage
        session={session}
        profile={null}
        required
        returnTo={returnTo}
        onSaved={(savedProfile) => {
          setProfileState({
            userId: session.user.id,
            loading: false,
            data: savedProfile,
            error: "",
          });
        }}
        onSignOut={signOut}
      />
    );
  }

  if (profileMatch && session) {
    let returnTo = "/";
    if (profileMatch[1]) {
      try { returnTo = decodeURIComponent(profileMatch[1]); } catch { returnTo = "/"; }
    }
    return (
      <ProfilePage
        session={session}
        profile={currentProfile}
        required={false}
        returnTo={returnTo}
        onSaved={(savedProfile) => {
          setProfileState({
            userId: session.user.id,
            loading: false,
            data: savedProfile,
            error: "",
          });
        }}
        onSignOut={signOut}
      />
    );
  }

  if (shareId) {
    return (
      <PublicFilePage
        shareId={shareId}
        session={session}
        profile={currentProfile}
        onProfile={goToProfile}
      />
    );
  }

  if (userMatch) {
    return (
      <PublicProfilePage
        username={decodeURIComponent(userMatch[1])}
        session={session}
        profile={currentProfile}
        onProfile={goToProfile}
      />
    );
  }

  if (!session && signInMatch) {
    return (
      <AuthPage
        onSignedIn={() => {
          try {
            window.location.hash = decodeURIComponent(signInMatch[1]);
          } catch {
            window.location.hash = "";
          }
        }}
      />
    );
  }

  return (
    <>
      {session ? (
        <Dashboard
          session={session}
          profile={currentProfile}
          onProfile={goToProfile}
          onSignOut={signOut}
        />
      ) : (
        <AuthPage />
      )}
      {session ? (
        <PasswordRecoveryDialog
          open={recoveryOpen}
          onClose={() => setRecoveryOpen(false)}
        />
      ) : null}
    </>
  );
}

export default function App() {
  return (
    <M3eTheme>
      <AppContent />
    </M3eTheme>
  );
}
