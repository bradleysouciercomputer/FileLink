import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  AppBar,
  Avatar as MuiAvatar,
  Box,
  Button,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  LinearProgress,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Toolbar,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  AccountCircle,
  AcUnitOutlined,
  ArrowBack,
  AudioFileOutlined,
  CloudUploadOutlined,
  Close,
  ContentCopyOutlined,
  Delete,
  DownloadOutlined,
  InsertDriveFileOutlined,
  Logout,
  PictureAsPdfOutlined,
  SettingsOutlined,
  ImageOutlined,
  VideoFileOutlined,
} from "@mui/icons-material";
import { supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase.js";

const BUCKET = "files";
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const TEXT_PREVIEW_LIMIT = 2 * 1024 * 1024;
const CHRISTMAS_THEME_STORAGE_KEY = "filelink-christmas-theme";
// The seasonal theme is available through December 26, 2026 (local time).
const CHRISTMAS_THEME_END = new Date(2026, 11, 27, 0, 0, 0, 0);

function isChristmasThemeAvailable() {
  return Date.now() < CHRISTMAS_THEME_END.getTime();
}

function getSavedChristmasThemePreference() {
  if (!isChristmasThemeAvailable()) return false;
  try {
    return window.localStorage.getItem(CHRISTMAS_THEME_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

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
  if (mimeType && mimeType.startsWith("image/")) return <ImageOutlined />;
  if (mimeType === "application/pdf") return <PictureAsPdfOutlined />;
  if (mimeType && mimeType.startsWith("video/")) return <VideoFileOutlined />;
  if (mimeType && mimeType.startsWith("audio/")) return <AudioFileOutlined />;
  return <InsertDriveFileOutlined />;
}

function DismissibleAlert({ severity, onClose, children }) {
  return (
    <Alert
      severity={severity}
      action={
        <Tooltip title="Close">
          <IconButton
            aria-label="Close"
            color="inherit"
            size="small"
            onClick={onClose}
          >
            <Close fontSize="inherit" />
          </IconButton>
        </Tooltip>
      }
    >
      {children}
    </Alert>
  );
}

function AppHeader({ session, profile, onSignOut, onHome, onSignIn, onProfile, publicPage = false }) {
  const [accountAnchor, setAccountAnchor] = useState(null);
  const accountMenuOpen = Boolean(accountAnchor);
  const [christmasThemeOn, setChristmasThemeOn] = useState(getSavedChristmasThemePreference);

  useEffect(() => {
    const shouldApplyTheme = isChristmasThemeAvailable() && christmasThemeOn;
    document.body.classList.toggle("christmas-theme", shouldApplyTheme);

    try {
      if (shouldApplyTheme) {
        window.localStorage.setItem(CHRISTMAS_THEME_STORAGE_KEY, "true");
      } else {
        window.localStorage.removeItem(CHRISTMAS_THEME_STORAGE_KEY);
      }
    } catch {
      // The theme still works for this page if browser storage is unavailable.
    }

    return () => {
      document.body.classList.remove("christmas-theme");
    };
  }, [christmasThemeOn]);

  useEffect(() => {
    const timeRemaining = CHRISTMAS_THEME_END.getTime() - Date.now();
    if (timeRemaining <= 0) {
      setChristmasThemeOn(false);
      return undefined;
    }

    const expiryTimer = window.setTimeout(() => {
      setChristmasThemeOn(false);
    }, timeRemaining);

    return () => window.clearTimeout(expiryTimer);
  }, []);

  function closeAccountMenu() {
    setAccountAnchor(null);
  }

  function handleSignOut() {
    closeAccountMenu();
    onSignOut?.();
  }

  function handleProfile() {
    closeAccountMenu();
    onProfile?.();
  }

  return (
    <AppBar position="static" color="default" elevation={0}>
      <Toolbar>
        {publicPage ? (
          <IconButton
            edge="start"
            color="inherit"
            aria-label="Back to FileLink"
            onClick={onHome}
            sx={{ mr: 1 }}
          >
            <ArrowBack />
          </IconButton>
        ) : null}
        <Typography
          variant="h6"
          component="button"
          onClick={onHome}
          className={christmasThemeOn ? "christmas-brand" : undefined}
          sx={{
            border: 0,
            padding: 0,
            background: "none",
            color: "inherit",
            cursor: "pointer",
            font: "inherit",
            fontWeight: 600,
          }}
        >
          FileLink
        </Typography>
        <Box sx={{ flexGrow: 1 }} />
        {isChristmasThemeAvailable() ? (
          <Tooltip title={christmasThemeOn ? "Turn off Christmas theme" : "Turn on Christmas theme"}>
            <IconButton
              size="small"
              color={christmasThemeOn ? "success" : "inherit"}
              aria-label={christmasThemeOn ? "Turn off Christmas theme" : "Turn on Christmas theme"}
              aria-pressed={christmasThemeOn}
              onClick={() => setChristmasThemeOn((enabled) => !enabled)}
              sx={{ mr: 1 }}
            >
              <AcUnitOutlined fontSize="small" />
            </IconButton>
          </Tooltip>
        ) : null}
        {session ? (
          <Stack direction="row" spacing={1} alignItems="center">
            {publicPage ? (
              <Button color="inherit" onClick={onHome}>
                My files
              </Button>
            ) : null}
            <Tooltip title="Account">
              <IconButton
                color="inherit"
                aria-label="Account menu"
                aria-controls={accountMenuOpen ? "filelink-account-menu" : undefined}
                aria-haspopup="true"
                aria-expanded={accountMenuOpen ? "true" : undefined}
                onClick={(event) => setAccountAnchor(event.currentTarget)}
              >
                {profile?.avatar_path ? (
                  <MuiAvatar
                    src={profilePhotoUrl(profile.avatar_path)}
                    alt="Profile photo"
                    sx={{ width: 28, height: 28 }}
                  />
                ) : (
                  <AccountCircle />
                )}
              </IconButton>
            </Tooltip>
            <Menu
              id="filelink-account-menu"
              anchorEl={accountAnchor}
              open={accountMenuOpen}
              onClose={closeAccountMenu}
              anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
              transformOrigin={{ vertical: "top", horizontal: "right" }}
            >
              {profile ? (
                <Box sx={{ px: 2, py: 1.5 }}>
                  <Stack direction="row" spacing={1.25} alignItems="center">
                    <MuiAvatar
                      src={profilePhotoUrl(profile.avatar_path)}
                      alt=""
                      sx={{ width: 38, height: 38 }}
                    >
                      {(profile.display_name || profile.username || "U").slice(0, 1).toUpperCase()}
                    </MuiAvatar>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="subtitle2" noWrap>
                        {profile.display_name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" noWrap>
                        @{profile.username}
                      </Typography>
                    </Box>
                  </Stack>
                </Box>
              ) : null}
              <Box sx={{ px: 2, py: 1, maxWidth: 280 }}>
                <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
                  {session.user.email}
                </Typography>
              </Box>
              {profile && onProfile ? (
                <MenuItem onClick={handleProfile}>
                  <ListItemIcon>
                    <AccountCircle fontSize="small" />
                  </ListItemIcon>
                  <ListItemText>Your profile</ListItemText>
                </MenuItem>
              ) : null}
              <Divider />
              <MenuItem onClick={handleSignOut}>
                <ListItemIcon>
                  <Logout fontSize="small" />
                </ListItemIcon>
                <ListItemText>Sign out</ListItemText>
              </MenuItem>
            </Menu>
          </Stack>
        ) : publicPage ? (
          <Button color="inherit" onClick={onSignIn || onHome}>
            Sign in
          </Button>
        ) : null}
      </Toolbar>
    </AppBar>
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
      <Container className="app-main auth-main">
        <Paper variant="outlined" className="auth-panel">
          <Stack spacing={2.5}>
            <Box>
              <Typography variant="h5" component="h1" gutterBottom>
                {isRecover ? "Reset your password" : isSignup ? "Create your account" : "Sign in"}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {isRecover
                  ? "We'll email you a link to choose a new password."
                  : "Upload files and share them with a link."}
              </Typography>
            </Box>

            {error ? <Alert severity="error">{error}</Alert> : null}
            {message ? <Alert severity="success">{message}</Alert> : null}

            <Box component="form" onSubmit={submit}>
              <Stack spacing={2}>
                <TextField
                  label="Email address"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  fullWidth
                />
                {!isRecover ? (
                  <TextField
                    label="Password"
                    type="password"
                    autoComplete={isSignup ? "new-password" : "current-password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    fullWidth
                  />
                ) : null}
                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  disabled={busy}
                  fullWidth
                  startIcon={busy ? <CircularProgress size={18} color="inherit" /> : null}
                >
                  {busy
                    ? "Please wait…"
                    : isRecover
                      ? "Send reset link"
                      : isSignup
                        ? "Create account"
                        : "Sign in"}
                </Button>
              </Stack>
            </Box>

            <Divider />
            {isRecover ? (
              <Button onClick={() => { setMode("signin"); setMessage(""); setError(""); }}>
                Back to sign in
              </Button>
            ) : (
              <Stack spacing={0.5}>
                <Button
                  onClick={() => {
                    setMode(isSignup ? "signin" : "signup");
                    setMessage("");
                    setError("");
                  }}
                >
                  {isSignup ? "Already have an account? Sign in" : "Create an account"}
                </Button>
                {!isSignup ? (
                  <Button
                    color="inherit"
                    onClick={() => { setMode("recover"); setMessage(""); setError(""); }}
                  >
                    Forgot password?
                  </Button>
                ) : null}
              </Stack>
            )}
          </Stack>
        </Paper>
      </Container>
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
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <Box component="form" onSubmit={submit}>
        <DialogTitle>Choose a new password</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            <TextField
              label="New password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              fullWidth
            />
            <TextField
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              required
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={busy}>
            {busy ? "Saving…" : "Save password"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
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
      <Container className="app-main">
        <Stack spacing={3}>
          <Box className="christmas-welcome-banner">
            <Box className="christmas-banner-copy">
              <Typography className="christmas-banner-kicker">
                SEASON'S GREETINGS · DECEMBER 2026
              </Typography>
              <Typography variant="h5" component="h2" gutterBottom>
                Share a little holiday cheer.
              </Typography>
              <Typography variant="body1">
                Your files are ready for the most wonderful time of the year.
              </Typography>
            </Box>
            <Box className="christmas-banner-art" aria-hidden="true">
              <span className="christmas-banner-tree">🎄</span>
              <span className="christmas-banner-gift">🎁</span>
              <span className="christmas-banner-star">✦</span>
            </Box>
          </Box>
          <Box>
            <Typography variant="h4" component="h1" gutterBottom>
              Your files
            </Typography>
            <Typography variant="body1" color="text.secondary">
              Upload a file and share its unique link with anyone.
            </Typography>
          </Box>

          {notice ? <DismissibleAlert severity="success" onClose={() => setNotice("")}>{notice}</DismissibleAlert> : null}
          {error ? <DismissibleAlert severity="error" onClose={() => setError("")}>{error}</DismissibleAlert> : null}

          <Paper
            variant="outlined"
            onDragOver={(event) => event.preventDefault()}
            onDrop={onDrop}
            sx={{ p: { xs: 2, sm: 3 } }}
          >
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={2}
              alignItems={{ xs: "stretch", sm: "center" }}
            >
              <Box sx={{ flexGrow: 1 }}>
                <Typography variant="h6">Upload files</Typography>
                <Typography variant="body2" color="text.secondary">
                  Any file type. Up to 50 MiB per file. You can also drag files here.
                </Typography>
                {uploading ? (
                  <Box sx={{ mt: 1.5 }}>
                    <Typography variant="body2" color="text.secondary" gutterBottom>
                      {uploadStatus}
                    </Typography>
                    <LinearProgress />
                  </Box>
                ) : null}
              </Box>
              <input
                ref={inputRef}
                type="file"
                multiple
                hidden
                onChange={onInputChange}
              />
              <Button
                variant="contained"
                startIcon={<CloudUploadOutlined />}
                onClick={() => inputRef.current?.click()}
                disabled={uploading}
              >
                Select files
              </Button>
            </Stack>
          </Paper>

          <Box>
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
              <Typography variant="h6">Uploaded files</Typography>
              <Button onClick={loadFiles} disabled={loading || uploading} size="small">
                Refresh
              </Button>
            </Stack>

            <TableContainer component={Paper} variant="outlined">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>File</TableCell>
                    <TableCell>Size</TableCell>
                    <TableCell>Uploaded</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={4} align="center" sx={{ py: 5 }}>
                        <CircularProgress size={26} />
                      </TableCell>
                    </TableRow>
                  ) : files.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} align="center" sx={{ py: 5 }}>
                        <Stack spacing={1} alignItems="center">
                          <InsertDriveFileOutlined color="disabled" fontSize="large" />
                          <Typography color="text.secondary">You haven't uploaded any files yet.</Typography>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ) : (
                    files.map((file) => (
                      <TableRow key={file.id} hover>
                        <TableCell sx={{ minWidth: 180, maxWidth: 360 }}>
                          <Stack direction="row" spacing={1.25} alignItems="center">
                            <FileTypeIcon mimeType={file.mime_type} />
                            <Box sx={{ minWidth: 0 }}>
                              <Button
                                color="inherit"
                                onClick={() => { window.location.hash = "/file/" + file.share_id; }}
                                sx={{
                                  justifyContent: "flex-start",
                                  minWidth: 0,
                                  maxWidth: "100%",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                  textTransform: "none",
                                  p: 0,
                                }}
                                title={file.filename}
                              >
                                {file.filename}
                              </Button>
                              <Typography variant="caption" color="text.secondary" display="block">
                                {file.is_private ? "Private" : "Anyone with link"} · {file.comments_enabled === false ? "Comments off" : "Comments on"}
                              </Typography>
                            </Box>
                          </Stack>
                        </TableCell>
                        <TableCell>{formatBytes(file.size_bytes)}</TableCell>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDate(file.created_at)}</TableCell>
                        <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                          <Tooltip title="File settings">
                            <IconButton
                              aria-label={"Settings for " + file.filename}
                              onClick={() => openFileSettings(file)}
                              size="small"
                            >
                              <SettingsOutlined fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Copy link">
                            <IconButton
                              aria-label={"Copy link for " + file.filename}
                              onClick={() => copyLink(file)}
                              size="small"
                            >
                              <ContentCopyOutlined fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Delete file">
                            <IconButton
                              aria-label={"Delete " + file.filename}
                              onClick={() => setDeleteTarget(file)}
                              size="small"
                            >
                              <Delete fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
          <Typography variant="caption" color="text.secondary">
            Public files can be opened by anyone with their link. Private files can only be opened by you. Your dashboard and file list remain private.
          </Typography>
        </Stack>
      </Container>

      <Dialog
        open={Boolean(settingsTarget)}
        onClose={() => !savingSettings && setSettingsTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>File settings</DialogTitle>
        <DialogContent>
          {settingsTarget && settingsDraft ? (
            <Stack spacing={2.5} sx={{ pt: 1 }}>
              <Box>
                <Typography variant="subtitle2" sx={{ overflowWrap: "anywhere" }}>
                  {settingsTarget.filename}
                </Typography>
              </Box>
              <Box>
                <FormControlLabel
                  control={
                    <Switch
                      checked={settingsDraft.is_private}
                      onChange={(event) => setSettingsDraft((current) => ({
                        ...current,
                        is_private: event.target.checked,
                      }))}
                      disabled={savingSettings}
                    />
                  }
                  label="Private file"
                />
                <Typography variant="body2" color="text.secondary">
                  Only you can open this file. Its public share link and previously issued file URLs will stop working.
                </Typography>
              </Box>
              <Divider />
              <Box>
                <FormControlLabel
                  control={
                    <Switch
                      checked={settingsDraft.comments_enabled}
                      onChange={(event) => setSettingsDraft((current) => ({
                        ...current,
                        comments_enabled: event.target.checked,
                      }))}
                      disabled={savingSettings}
                    />
                  }
                  label="Allow comments"
                />
                <Typography variant="body2" color="text.secondary">
                  When turned off, visitors cannot post new comments. Existing comments remain visible.
                </Typography>
              </Box>
            </Stack>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSettingsTarget(null)} disabled={savingSettings}>
            Cancel
          </Button>
          <Button variant="contained" onClick={saveFileSettings} disabled={savingSettings || !settingsDraft}>
            {savingSettings ? "Saving…" : "Save"}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete file?</DialogTitle>
        <DialogContent>
          <Typography>
            {deleteTarget ? "Are you sure you want to permanently delete " + deleteTarget.filename + "?" : ""}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={deleteFile}>Delete</Button>
        </DialogActions>
      </Dialog>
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
      return (
        <Box sx={{ textAlign: "center", p: 2 }}>
          <Box component="img" src={fileUrl} alt={file.filename} className="file-preview" />
        </Box>
      );
    }
    if (mimeType === "application/pdf") {
      return (
        <Box
          component="iframe"
          title={file.filename}
          src={fileUrl}
          sx={{ width: "100%", height: "72vh", border: 0 }}
        />
      );
    }
    if (mimeType.startsWith("video/")) {
      return <Box component="video" src={fileUrl} controls className="file-preview" sx={{ width: "100%" }} />;
    }
    if (mimeType.startsWith("audio/")) {
      return <Box component="audio" src={fileUrl} controls sx={{ width: "100%" }} />;
    }
    if (canShowText && previewText) {
      return (
        <Box component="pre" className="text-preview">
          {previewText}
        </Box>
      );
    }
    return (
      <Box sx={{ p: 4, textAlign: "center" }}>
        <FileTypeIcon mimeType={mimeType} />
        <Typography sx={{ mt: 1 }} color="text.secondary">
          Preview isn't available for this file type. You can download the original file.
        </Typography>
      </Box>
    );
  }

  function renderComment(comment, depth = 0) {
    return (
      <Box
        key={comment.id}
        sx={{
          ...(depth > 0 ? { ml: { xs: 1, sm: 2 }, pl: 1.5, borderLeft: 2, borderColor: "divider" } : {}),
        }}
      >
        <Stack direction="row" spacing={1.25} alignItems="flex-start">
          <MuiAvatar
            src={comment.avatar_url || undefined}
            alt=""
            sx={{ width: 36, height: 36, fontSize: 14, flexShrink: 0 }}
          >
            {(comment.display_name || comment.username || "U").slice(0, 1).toUpperCase()}
          </MuiAvatar>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={{ xs: 0, sm: 1 }}
              alignItems={{ xs: "flex-start", sm: "baseline" }}
            >
              <Typography
                variant="subtitle2"
                component={comment.username ? "button" : "span"}
                onClick={comment.username ? () => {
                  window.location.hash = "/user/" + encodeURIComponent(comment.username);
                } : undefined}
                sx={comment.username ? {
                  border: 0,
                  p: 0,
                  background: "none",
                  color: "inherit",
                  cursor: "pointer",
                  font: "inherit",
                  fontWeight: 600,
                  textAlign: "left",
                  "&:hover": { textDecoration: "underline" },
                } : undefined}
              >
                {comment.display_name || comment.author_label}
              </Typography>
              {comment.username ? (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  component="button"
                  onClick={() => {
                    window.location.hash = "/user/" + encodeURIComponent(comment.username);
                  }}
                  sx={{
                    border: 0,
                    p: 0,
                    background: "none",
                    color: "text.secondary",
                    cursor: "pointer",
                    font: "inherit",
                    "&:hover": { textDecoration: "underline" },
                  }}
                >
                  @{comment.username}
                </Typography>
              ) : null}
              <Typography variant="caption" color="text.secondary">
                {formatDate(comment.created_at)}
                {comment.author_label === "File owner" ? " · File owner" : ""}
              </Typography>
            </Stack>
            <Typography
              variant="body2"
              sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", mt: 0.5 }}
            >
              {comment.body}
            </Typography>
          </Box>
        </Stack>

        <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 0.25, ml: 5.5 }}>
          {file.comments_enabled !== false ? (
            <Button
              size="small"
              color="inherit"
              onClick={() => {
                if (!session) {
                  window.location.hash = "/signin?return=" + encodeURIComponent("/file/" + shareId);
                  return;
                }
                setReplyTarget(comment.id);
                setReplyBody("");
              }}
            >
              Reply
            </Button>
          ) : null}
          {comment.can_delete ? (
            <Tooltip title="Delete comment">
              <IconButton
                size="small"
                aria-label="Delete comment"
                onClick={() => setCommentToDelete(comment)}
                sx={{
                  width: 32,
                  height: 32,
                  minWidth: 32,
                  minHeight: 32,
                  p: 0,
                  flexShrink: 0,
                  borderRadius: "50%",
                  aspectRatio: "1 / 1",
                }}
              >
                <Delete fontSize="small" />
              </IconButton>
            </Tooltip>
          ) : null}
        </Stack>

        {replyTarget === comment.id && session ? (
          <Box
            component="form"
            onSubmit={(event) => submitComment(event, comment.id)}
            sx={{ mt: 1, ml: 5.5 }}
          >
            <Stack spacing={1} alignItems="flex-start">
              <TextField
                label={"Reply to " + (comment.display_name || comment.username || "comment")}
                placeholder="Write a reply…"
                value={replyBody}
                onChange={(event) => setReplyBody(event.target.value.slice(0, 3000))}
                multiline
                minRows={2}
                maxRows={5}
                fullWidth
                helperText={replyBody.length + "/3000"}
                autoFocus
              />
              <Stack direction="row" spacing={1}>
                <Button
                  type="submit"
                  size="small"
                  variant="contained"
                  disabled={!replyBody.trim() || postingComment}
                >
                  {postingComment ? "Posting…" : "Post reply"}
                </Button>
                <Button
                  size="small"
                  color="inherit"
                  disabled={postingComment}
                  onClick={() => {
                    setReplyTarget(null);
                    setReplyBody("");
                  }}
                >
                  Cancel
                </Button>
              </Stack>
            </Stack>
          </Box>
        ) : null}

        {comment.replies.length > 0 ? (
          <Stack spacing={1.75} sx={{ mt: 1.5 }}>
            {comment.replies.map((reply) => renderComment(reply, depth + 1))}
          </Stack>
        ) : null}
      </Box>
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
      <Container className="app-main">
        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
            <CircularProgress />
          </Box>
        ) : error ? (
          <Stack spacing={2} alignItems="flex-start">
            <Alert severity="error">{error}</Alert>
            <Button onClick={() => { window.location.hash = ""; }}>Go to FileLink</Button>
          </Stack>
        ) : file ? (
          <Stack spacing={2.5}>
            <Box>
              <Typography variant="h5" component="h1" sx={{ overflowWrap: "anywhere" }}>
                {file.filename}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {formatBytes(file.size_bytes)} · {mimeType} · Uploaded {formatDate(file.created_at)}
              </Typography>
              <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mt: 1.5 }}>
                <MuiAvatar
                  src={file.uploader?.avatar_url || undefined}
                  alt=""
                  sx={{ width: 36, height: 36, fontSize: 14 }}
                >
                  {(file.uploader?.display_name || file.uploader?.username || "U").slice(0, 1).toUpperCase()}
                </MuiAvatar>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="caption" color="text.secondary" display="block">
                    Uploaded by
                  </Typography>
                  {file.uploader ? (
                    <Stack direction="row" spacing={1} alignItems="baseline" flexWrap="wrap">
                      <Typography
                        variant="subtitle2"
                        component="button"
                        onClick={() => {
                          window.location.hash = "/user/" + encodeURIComponent(file.uploader.username);
                        }}
                        sx={{
                          border: 0,
                          p: 0,
                          background: "none",
                          color: "inherit",
                          cursor: "pointer",
                          font: "inherit",
                          fontWeight: 600,
                          "&:hover": { textDecoration: "underline" },
                        }}
                      >
                        {file.uploader.display_name}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        component="button"
                        onClick={() => {
                          window.location.hash = "/user/" + encodeURIComponent(file.uploader.username);
                        }}
                        sx={{
                          border: 0,
                          p: 0,
                          background: "none",
                          color: "text.secondary",
                          cursor: "pointer",
                          font: "inherit",
                          "&:hover": { textDecoration: "underline" },
                        }}
                      >
                        @{file.uploader.username}
                      </Typography>
                    </Stack>
                  ) : (
                    <Typography variant="subtitle2">FileLink member</Typography>
                  )}
                </Box>
              </Stack>
            </Box>
            <Stack direction="row" spacing={1} flexWrap="wrap">
              <Button
                component="a"
                href={downloadUrl}
                variant="contained"
                startIcon={<DownloadOutlined />}
              >
                Download
              </Button>
              <Button
                variant="outlined"
                startIcon={<ContentCopyOutlined />}
                onClick={copyLink}
              >
                Copy link
              </Button>
            </Stack>
            {error ? <DismissibleAlert severity="error" onClose={() => setError("")}>{error}</DismissibleAlert> : null}
            <Paper variant="outlined" sx={{ overflow: "hidden" }}>
              {previewContent()}
            </Paper>

            <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
              <Stack spacing={2}>
                <Box>
                  <Typography variant="h6" component="h2">
                    Comments ({commentCount})
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Discuss this file. Commenters' email addresses are never shown.
                  </Typography>
                </Box>

                {commentError ? (
                  <DismissibleAlert severity="error" onClose={() => setCommentError("")}>
                    {commentError}
                  </DismissibleAlert>
                ) : null}

                {file.comments_enabled === false ? (
                  <Typography variant="body2" color="text.secondary">
                    Comments are turned off by the file owner. Existing comments remain visible.
                  </Typography>
                ) : session ? (
                  <Box component="form" onSubmit={submitComment}>
                    <Stack spacing={1.5} alignItems="flex-start">
                      <TextField
                        label="Write a comment"
                        placeholder="Add to the conversation…"
                        value={commentBody}
                        onChange={(event) => setCommentBody(event.target.value.slice(0, 3000))}
                        multiline
                        minRows={2}
                        maxRows={6}
                        fullWidth
                        helperText={commentBody.length + "/3000"}
                      />
                      <Button
                        type="submit"
                        variant="contained"
                        disabled={!commentBody.trim() || postingComment}
                        startIcon={postingComment ? <CircularProgress size={18} color="inherit" /> : null}
                      >
                        {postingComment ? "Posting…" : "Post comment"}
                      </Button>
                    </Stack>
                  </Box>
                ) : (
                  <Stack direction={{ xs: "column", sm: "row" }} alignItems={{ xs: "stretch", sm: "center" }} spacing={1}>
                    <Typography variant="body2" color="text.secondary" sx={{ flexGrow: 1 }}>
                      Sign in with a FileLink account to leave a comment.
                    </Typography>
                    <Button
                      variant="outlined"
                      onClick={() => {
                        window.location.hash = "/signin?return=" + encodeURIComponent("/file/" + shareId);
                      }}
                    >
                      Sign in to comment
                    </Button>
                  </Stack>
                )}

                <Divider />

                {commentsLoading ? (
                  <Box sx={{ display: "flex", justifyContent: "center", py: 2 }}>
                    <CircularProgress size={24} />
                  </Box>
                ) : comments.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    No comments yet.
                  </Typography>
                ) : (
                  <Stack spacing={2}>
                    {commentThreads.map((comment) => (
                      <Box key={comment.id}>
                        {renderComment(comment)}
                        <Divider sx={{ mt: 2 }} />
                      </Box>
                    ))}
                  </Stack>
                )}
              </Stack>
            </Paper>

            <Typography variant="caption" color="text.secondary">
              {file.is_private
                ? "Private file. Only the owner can access it."
                : "Shared with FileLink. Anyone with this link can access this file."}
            </Typography>
          </Stack>
        ) : null}
      </Container>

      <Dialog
        open={Boolean(commentToDelete)}
        onClose={() => !deletingComment && setCommentToDelete(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Delete comment?</DialogTitle>
        <DialogContent>
          <Typography>
            This comment will be permanently removed.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCommentToDelete(null)} disabled={deletingComment}>
            Cancel
          </Button>
          <Button color="error" variant="contained" onClick={confirmDeleteComment} disabled={deletingComment}>
            {deletingComment ? "Deleting…" : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>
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
      <Container className="app-main auth-main">
        <Paper variant="outlined" className="auth-panel" sx={{ maxWidth: 520 }}>
          <Stack spacing={2.5}>
            <Box>
              <Typography variant="h5" component="h1" gutterBottom>
                {required ? "Create your FileLink profile" : "Your profile"}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {required
                  ? "Before using FileLink, set up your public profile. You can change your display name, bio, and photo later."
                  : "Your profile is visible to people who visit your FileLink profile or see your comments."}
              </Typography>
            </Box>

            {error ? <Alert severity="error">{error}</Alert> : null}
            {cleanupWarning ? <Alert severity="warning">{cleanupWarning}</Alert> : null}

            <Box component="form" onSubmit={submit}>
              <Stack spacing={2}>
                <Stack direction="row" spacing={2} alignItems="center">
                  <MuiAvatar
                    src={photoPreview || undefined}
                    alt="Profile photo preview"
                    sx={{ width: 88, height: 88, fontSize: 30 }}
                  >
                    {(displayName || username || "U").slice(0, 1).toUpperCase()}
                  </MuiAvatar>
                  <Stack spacing={0.5} alignItems="flex-start">
                    <Button component="label" variant="outlined" startIcon={<CloudUploadOutlined />} disabled={busy}>
                      {photoFile || photoPreview ? "Change photo" : "Add profile photo"}
                      <input
                        hidden
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={choosePhoto}
                      />
                    </Button>
                    {profile?.avatar_path || photoFile ? (
                      <Button
                        size="small"
                        color="inherit"
                        disabled={busy}
                        onClick={() => {
                          setPhotoFile(null);
                          setRemovePhoto(true);
                          setCleanupWarning("");
                        }}
                      >
                        Remove photo
                      </Button>
                    ) : null}
                    <Typography variant="caption" color="text.secondary">
                      JPG, PNG, WebP, or GIF · 2 MiB maximum
                    </Typography>
                  </Stack>
                </Stack>

                <TextField
                  label="Display name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value.slice(0, 40))}
                  required
                  fullWidth
                  autoComplete="name"
                  inputProps={{ maxLength: 40 }}
                />
                <TextField
                  label="Username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value.toLowerCase().slice(0, 24))}
                  required
                  disabled={Boolean(profile)}
                  fullWidth
                  autoComplete="username"
                  inputProps={{ maxLength: 24, autoCapitalize: "none", spellCheck: false }}
                  helperText={profile
                    ? "Usernames cannot be changed after profile creation."
                    : "3–24 characters. Lowercase letters, numbers, and underscores only."}
                />
                <TextField
                  label="Bio"
                  value={bio}
                  onChange={(event) => setBio(event.target.value.slice(0, 240))}
                  multiline
                  minRows={3}
                  maxRows={5}
                  fullWidth
                  helperText={bio.length + "/240"}
                />
                <Typography variant="caption" color="text.secondary">
                  Signed in as {session.user.email}
                </Typography>
                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  disabled={busy}
                  startIcon={busy ? <CircularProgress size={18} color="inherit" /> : null}
                >
                  {busy ? "Saving…" : cleanupWarning ? "Retry cleanup" : required ? "Create profile" : "Save profile"}
                </Button>
              </Stack>
            </Box>
          </Stack>
        </Paper>
      </Container>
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
      <Container className="app-main">
        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
            <CircularProgress />
          </Box>
        ) : error ? (
          <Alert severity="error">{error}</Alert>
        ) : !userProfile ? (
          <Alert severity="info">This FileLink profile could not be found.</Alert>
        ) : (
          <Paper variant="outlined" sx={{ maxWidth: 640, mx: "auto", p: { xs: 2.5, sm: 4 } }}>
            <Stack spacing={2} alignItems="center" textAlign="center">
              <MuiAvatar
                src={profilePhotoUrl(userProfile.avatar_path) || undefined}
                alt={userProfile.display_name}
                sx={{ width: 112, height: 112, fontSize: 36 }}
              >
                {(userProfile.display_name || userProfile.username).slice(0, 1).toUpperCase()}
              </MuiAvatar>
              <Box>
                <Typography variant="h5" component="h1">
                  {userProfile.display_name}
                </Typography>
                <Typography color="text.secondary">
                  @{userProfile.username}
                </Typography>
              </Box>
              <Typography variant="body1" sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                {userProfile.bio || "This user hasn't added a bio yet."}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Member since {formatDate(userProfile.created_at)}
              </Typography>
            </Stack>
          </Paper>
        )}
      </Container>
    </>
  );
}

export default function App() {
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
      <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <CircularProgress />
      </Box>
    );
  }

  if (session && (
    profileState.userId !== session.user.id ||
    profileState.loading
  )) {
    return (
      <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <CircularProgress />
      </Box>
    );
  }

  if (session && profileState.error) {
    return (
      <>
        <AppHeader session={session} onSignOut={signOut} onHome={() => { window.location.hash = ""; }} />
        <Container className="app-main">
          <Stack spacing={2} alignItems="flex-start">
            <Alert severity="error">Unable to check your FileLink profile: {profileState.error}</Alert>
            <Button variant="contained" onClick={() => setProfileReload((value) => value + 1)}>
              Retry
            </Button>
          </Stack>
        </Container>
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
