import { useMemo, useRef, useState } from "react";
import "@m3e/web/theme";
import "@m3e/web/icon";
import "@m3e/web/button";
import "@m3e/web/icon-button";
import "@m3e/web/avatar";
import "@m3e/web/card";
import "@m3e/web/search";
import "@m3e/web/divider";
import "@m3e/web/snackbar";
import "@m3e/icons/outlined/folder_open";
import "@m3e/icons/outlined/cloud_upload";
import "@m3e/icons/outlined/search";
import "@m3e/icons/outlined/dashboard";
import "@m3e/icons/outlined/star";
import "@m3e/icons/outlined/delete";
import "@m3e/icons/outlined/settings";
import "@m3e/icons/outlined/more_vert";
import "@m3e/icons/outlined/description";
import "@m3e/icons/outlined/picture_as_pdf";
import "@m3e/icons/outlined/image";
import "@m3e/icons/outlined/archive";
import "@m3e/icons/outlined/download";
import "@m3e/icons/outlined/share";
import "@m3e/icons/outlined/content_copy";
import "@m3e/icons/outlined/arrow_back";
import "@m3e/icons/outlined/public";
import "@m3e/icons/outlined/lock";
import "@m3e/icons/outlined/check_circle";
import "@m3e/icons/outlined/chevron_right";
import "@m3e/icons/outlined/dark_mode";
import "@m3e/icons/outlined/light_mode";
import "@m3e/icons/outlined/send";
import "./M3EPreview.css";

const initialFiles = [
  { id: "f1", name: "Quarterly-report.pdf", type: "PDF document", size: "2.4 MB", date: "Dec 18, 2026", icon: "picture_as_pdf", shared: true, owner: "You" },
  { id: "f2", name: "Product-brief.docx", type: "Word document", size: "840 KB", date: "Dec 16, 2026", icon: "description", shared: true, owner: "You" },
  { id: "f3", name: "Brand-assets.zip", type: "ZIP archive", size: "18.2 MB", date: "Dec 14, 2026", icon: "archive", shared: false, owner: "You" },
  { id: "f4", name: "Team-photo.png", type: "PNG image", size: "4.1 MB", date: "Dec 12, 2026", icon: "image", shared: true, owner: "You" },
  { id: "f5", name: "Project-timeline.pdf", type: "PDF document", size: "1.1 MB", date: "Dec 10, 2026", icon: "picture_as_pdf", shared: false, owner: "You" },
];

const initialComments = [
  { id: 1, name: "Jordan Lee", initials: "JL", time: "Yesterday", text: "The overview looks great. I added a few notes to the second section." },
  { id: 2, name: "Taylor Morgan", initials: "TM", time: "2 hours ago", text: "Thanks! The updated version is much easier to follow." },
];

function toast(message, action) {
  const service = globalThis.M3eSnackbar;
  if (service?.open) service.open(message, action || true);
}

function FileGlyph({ name }) {
  return <span className="m3e-preview-file-icon"><m3e-icon name={name || "description"} /></span>;
}

export default function M3EPreview() {
  const [darkMode, setDarkMode] = useState(false);
  const [view, setView] = useState("dashboard");
  const [files, setFiles] = useState(initialFiles);
  const [selectedFile, setSelectedFile] = useState(initialFiles[0]);
  const [query, setQuery] = useState("");
  const [section, setSection] = useState("all");
  const [comments, setComments] = useState(initialComments);
  const [newComment, setNewComment] = useState("");
  const [uploadNotice, setUploadNotice] = useState("");
  const uploadRef = useRef(null);

  const visibleFiles = useMemo(() => files.filter((file) => {
    const matchesQuery = file.name.toLowerCase().includes(query.toLowerCase());
    const matchesSection = section === "all" || (section === "shared" ? file.shared : section === "private" ? !file.shared : section === "starred" ? file.id === "f1" : true);
    return matchesQuery && matchesSection;
  }), [files, query, section]);

  function openFile(file) {
    setSelectedFile(file);
    setView("file");
  }

  function copyLink() {
    const url = "https://filelink.example/#/file/" + selectedFile.id;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(() => toast("Share link copied")).catch(() => toast("Sample share link: " + url));
    } else {
      toast("Sample share link: " + url);
    }
  }

  function handleUpload(event) {
    const picked = Array.from(event.target.files || []);
    if (!picked.length) return;
    const added = picked.map((file, index) => ({
      id: "local-" + Date.now() + "-" + index,
      name: file.name,
      type: file.type || "File",
      size: file.size < 1024 * 1024 ? Math.max(1, Math.round(file.size / 1024)) + " KB" : (file.size / (1024 * 1024)).toFixed(1) + " MB",
      date: "Just now",
      icon: file.type?.startsWith("image/") ? "image" : file.type === "application/pdf" ? "picture_as_pdf" : "description",
      shared: false,
      owner: "You",
    }));
    setFiles((current) => [...added, ...current]);
    setUploadNotice(added.length === 1 ? added[0].name : added.length + " files");
    toast(added.length === 1 ? "Added to the sample list" : "Added " + added.length + " sample files");
    event.target.value = "";
  }

  function addComment(event) {
    event.preventDefault();
    const text = newComment.trim();
    if (!text) return;
    setComments((current) => [...current, { id: Date.now(), name: "Bradley Soucier", initials: "BS", time: "Just now", text }]);
    setNewComment("");
    toast("Comment added to this preview");
  }

  function returnToLive() {
    window.location.hash = "";
  }

  const navButton = (id, label, icon) => (
    <m3e-button
      className="m3e-preview-nav-button"
      variant={section === id && view === "dashboard" ? "tonal" : "text"}
      size="medium"
      onClick={() => { setView("dashboard"); setSection(id); }}
    >
      <m3e-icon slot="icon" name={icon} />
      <span>{label}</span>
    </m3e-button>
  );

  return (
    <div className="m3e-preview-root">
      <m3e-theme className="m3e-preview-theme" color="#5263A5" variant="expressive" scheme={darkMode ? "dark" : "light"}>
        <div className="m3e-preview-frame">
          <header className="m3e-preview-topbar">
            <div className="m3e-preview-brand">
              <span className="m3e-preview-brand-mark"><m3e-icon name="folder_open" /></span>
              <div className="m3e-preview-brand-copy">
                <div className="m3e-preview-brand-name">FileLink</div>
                <div className="m3e-preview-brand-tag">Material 3 Expressive preview</div>
              </div>
            </div>
            <div className="m3e-preview-top-actions">
              <m3e-button variant="text" size="small" onClick={returnToLive}>Return to current UI</m3e-button>
              <m3e-icon-button aria-label={darkMode ? "Switch to light theme" : "Switch to dark theme"} onClick={() => setDarkMode((value) => !value)}>
                <m3e-icon name={darkMode ? "light_mode" : "dark_mode"} />
              </m3e-icon-button>
              <div className="m3e-preview-account">
                <m3e-avatar>BS</m3e-avatar>
                <div className="m3e-preview-account-copy">
                  <div className="m3e-preview-account-name">Bradley Soucier</div>
                  <div className="m3e-preview-account-sub">@bradley</div>
                </div>
              </div>
            </div>
          </header>

          <aside className="m3e-preview-sidebar">
            <div className="m3e-preview-nav-group">
              <div className="m3e-preview-nav-label">Workspace</div>
              {navButton("all", "My files", "folder_open")}
              {navButton("shared", "Shared files", "public")}
              {navButton("starred", "Starred", "star")}
              {navButton("private", "Private", "lock")}
            </div>
            <div className="m3e-preview-nav-group">
              <div className="m3e-preview-nav-label">Manage</div>
              {navButton("settings", "Settings", "settings")}
              <m3e-button className="m3e-preview-nav-button" variant="text" size="medium" onClick={returnToLive}>
                <m3e-icon slot="icon" name="arrow_back" />
                <span>Current UI</span>
              </m3e-button>
            </div>
            <div className="m3e-preview-storage">
              <div className="m3e-preview-storage-title">Storage used</div>
              <div className="m3e-preview-storage-caption">26.6 MB of 100 MB</div>
              <div className="m3e-preview-storage-track"><div className="m3e-preview-storage-fill" /></div>
              <div className="m3e-preview-storage-caption">26% used</div>
            </div>
          </aside>

          <main className="m3e-preview-content">
            <div className="m3e-preview-content-inner">
              {view === "dashboard" ? (
                <>
                  <div className="m3e-preview-heading-row">
                    <div>
                      <div className="m3e-preview-eyebrow">Your workspace</div>
                      <h1 className="m3e-preview-page-title">{section === "all" ? "My files" : section === "shared" ? "Shared files" : section === "private" ? "Private files" : section === "starred" ? "Starred files" : "Settings"}</h1>
                      <p className="m3e-preview-page-subtitle">Manage your uploads and share files with a link.</p>
                    </div>
                    <div className="m3e-preview-heading-actions">
                      <m3e-button variant="filled" onClick={() => uploadRef.current?.click()}>
                        <m3e-icon slot="icon" name="cloud_upload" />
                        Upload files
                      </m3e-button>
                      <input ref={uploadRef} hidden type="file" multiple onChange={handleUpload} />
                    </div>
                  </div>

                  <div className="m3e-preview-stats">
                    <m3e-card variant="outlined"><div className="m3e-preview-stat">
                      <div className="m3e-preview-stat-label">Total files</div>
                      <div className="m3e-preview-stat-value">{files.length}</div>
                      <div className="m3e-preview-stat-foot"><m3e-icon name="check_circle" /> Ready to share</div>
                    </div></m3e-card>
                    <m3e-card variant="outlined"><div className="m3e-preview-stat">
                      <div className="m3e-preview-stat-label">Public links</div>
                      <div className="m3e-preview-stat-value">{files.filter((file) => file.shared).length}</div>
                      <div className="m3e-preview-stat-foot"><m3e-icon name="public" /> Anyone with a link</div>
                    </div></m3e-card>
                    <m3e-card variant="outlined"><div className="m3e-preview-stat">
                      <div className="m3e-preview-stat-label">Storage used</div>
                      <div className="m3e-preview-stat-value">26.6 MB</div>
                      <div className="m3e-preview-stat-foot">Of 100 MB sample quota</div>
                    </div></m3e-card>
                  </div>

                  <m3e-card className="m3e-preview-list-card" variant="outlined">
                    <div className="m3e-preview-list-toolbar">
                      <div>
                        <div className="m3e-preview-list-title">Recent files</div>
                        <div className="m3e-preview-list-caption">{visibleFiles.length} files in this view</div>
                      </div>
                      <m3e-search-bar className="m3e-preview-search" clearable>
                        <m3e-icon slot="leading" name="search" />
                        <input slot="input" placeholder="Search your files" value={query} onChange={(event) => setQuery(event.target.value)} />
                      </m3e-search-bar>
                    </div>
                    <table className="m3e-preview-table">
                      <thead><tr><th>Name</th><th>Visibility</th><th>Last updated</th><th>Size</th><th /></tr></thead>
                      <tbody>
                        {visibleFiles.map((file) => (
                          <tr key={file.id} onClick={() => openFile(file)}>
                            <td><div className="m3e-preview-file-cell"><FileGlyph name={file.icon} /><div><div className="m3e-preview-file-name">{file.name}</div><div className="m3e-preview-file-meta">{file.type}</div></div></div></td>
                            <td><span className={"m3e-preview-status " + (file.shared ? "public" : "private")}>{file.shared ? "Public link" : "Private"}</span></td>
                            <td>{file.date}</td>
                            <td>{file.size}</td>
                            <td><div className="m3e-preview-row-action"><m3e-icon-button aria-label={"More actions for " + file.name} onClick={(event) => { event.stopPropagation(); openFile(file); }}><m3e-icon name="more_vert" /></m3e-icon-button></div></td>
                          </tr>
                        ))}
                        {!visibleFiles.length ? <tr><td colSpan="5" style={{ textAlign: "center", padding: 32, color: "var(--md-sys-color-on-surface-variant)" }}>No files match this search.</td></tr> : null}
                      </tbody>
                    </table>
                  </m3e-card>
                  {uploadNotice ? <p className="m3e-preview-page-subtitle" style={{ marginTop: 12 }}>Added to preview only: {uploadNotice}</p> : null}
                </>
              ) : (
                <>
                  <m3e-button className="m3e-preview-back" variant="text" onClick={() => setView("dashboard")}>
                    <m3e-icon slot="icon" name="arrow_back" /> Back to my files
                  </m3e-button>
                  <div className="m3e-preview-breadcrumb">
                    <span onClick={() => setView("dashboard")} style={{ cursor: "pointer" }}>My files</span>
                    <m3e-icon name="chevron_right" />
                    <span>{selectedFile.name}</span>
                  </div>
                  <div className="m3e-preview-heading-row">
                    <div>
                      <div className="m3e-preview-eyebrow">Public file page · Sample</div>
                      <h1 className="m3e-preview-page-title">{selectedFile.name}</h1>
                      <p className="m3e-preview-page-subtitle">{selectedFile.type} · {selectedFile.size}</p>
                    </div>
                    <div className="m3e-preview-heading-actions">
                      <m3e-button variant="outlined" onClick={copyLink}><m3e-icon slot="icon" name="content_copy" /> Copy link</m3e-button>
                      <m3e-button variant="filled" onClick={() => toast("Downloads are disabled in the design preview")}><m3e-icon slot="icon" name="download" /> Download</m3e-button>
                    </div>
                  </div>

                  <div className="m3e-preview-detail-grid">
                    <div className="m3e-preview-detail-main">
                      <m3e-card variant="outlined"><div className="m3e-preview-preview-card">
                        <div className="m3e-preview-preview-label"><m3e-icon name="picture_as_pdf" /> File preview</div>
                        <div className="m3e-preview-preview-stage">
                          <div>
                            <div className="m3e-preview-document">
                              <div className="m3e-preview-document-icon"><m3e-icon name="picture_as_pdf" /></div>
                              <div style={{ fontWeight: 700, fontSize: 13 }}>Quarterly overview</div>
                              <div className="m3e-preview-document-line medium" />
                              <div className="m3e-preview-document-line" />
                              <div className="m3e-preview-document-line short" />
                              <div className="m3e-preview-document-line" />
                              <div className="m3e-preview-document-line medium" />
                              <div className="m3e-preview-document-line short" />
                            </div>
                            <div className="m3e-preview-preview-caption">Illustrative preview · sample content</div>
                          </div>
                        </div>
                        <div className="m3e-preview-uploader" style={{ marginTop: 18 }}>
                          <m3e-avatar>BS</m3e-avatar>
                          <div><div className="m3e-preview-uploader-name">Uploaded by Bradley Soucier</div><div className="m3e-preview-uploader-sub">@bradley · December 18, 2026</div></div>
                        </div>
                      </div></m3e-card>

                      <m3e-card variant="outlined"><div className="m3e-preview-comments">
                        <div className="m3e-preview-side-title">Comments <span style={{ color: "var(--md-sys-color-on-surface-variant)", fontWeight: 400 }}>({comments.length})</span></div>
                        {comments.map((comment) => (
                          <div className="m3e-preview-comment" key={comment.id}>
                            <m3e-avatar>{comment.initials}</m3e-avatar>
                            <div className="m3e-preview-comment-body">
                              <div className="m3e-preview-comment-meta"><span className="m3e-preview-comment-name">{comment.name}</span><span className="m3e-preview-comment-time">{comment.time}</span></div>
                              <div className="m3e-preview-comment-text">{comment.text}</div>
                              <div className="m3e-preview-comment-actions"><m3e-button variant="text" size="small" onClick={() => toast("Reply controls are represented in the current app, not connected in this sample")}>Reply</m3e-button></div>
                            </div>
                          </div>
                        ))}
                        <form className="m3e-preview-comment-form" onSubmit={addComment}>
                          <input aria-label="Add a comment" placeholder="Write a comment…" value={newComment} onChange={(event) => setNewComment(event.target.value)} />
                          <m3e-icon-button type="submit" aria-label="Post comment"><m3e-icon name="send" /></m3e-icon-button>
                        </form>
                      </div></m3e-card>
                    </div>

                    <div className="m3e-preview-side-stack">
                      <m3e-card variant="outlined"><div className="m3e-preview-side-card">
                        <div className="m3e-preview-side-title">File information</div>
                        <div className="m3e-preview-info-row"><span>File type</span><strong>{selectedFile.type}</strong></div>
                        <div className="m3e-preview-info-row"><span>File size</span><strong>{selectedFile.size}</strong></div>
                        <div className="m3e-preview-info-row"><span>Visibility</span><strong>{selectedFile.shared ? "Public link" : "Private"}</strong></div>
                        <div className="m3e-preview-info-row"><span>Uploaded</span><strong>{selectedFile.date}</strong></div>
                      </div></m3e-card>
                      <m3e-card variant="outlined"><div className="m3e-preview-side-card">
                        <div className="m3e-preview-side-title">Share this file</div>
                        <div className="m3e-preview-share-url">https://filelink.example/#/file/{selectedFile.id}</div>
                        <m3e-button variant="tonal" style={{ width: "100%" }} onClick={copyLink}><m3e-icon slot="icon" name="share" /> Copy share link</m3e-button>
                      </div></m3e-card>
                    </div>
                  </div>
                </>
              )}
            </div>
          </main>

          <nav className="m3e-preview-bottom-nav" aria-label="Preview navigation">
            <m3e-button variant={section === "all" ? "tonal" : "text"} size="small" onClick={() => { setView("dashboard"); setSection("all"); }}><m3e-icon slot="icon" name="folder_open" />Files</m3e-button>
            <m3e-button variant={section === "shared" ? "tonal" : "text"} size="small" onClick={() => { setView("dashboard"); setSection("shared"); }}><m3e-icon slot="icon" name="public" />Shared</m3e-button>
            <m3e-button variant="text" size="small" onClick={() => setDarkMode((value) => !value)}><m3e-icon slot="icon" name="settings" />Theme</m3e-button>
          </nav>
        </div>
      </m3e-theme>
      <div style={{ position: "fixed", right: 16, bottom: 16, zIndex: 8, fontSize: 11, color: "var(--md-sys-color-on-surface-variant)", background: "var(--md-sys-color-surface-container)", borderRadius: 99, padding: "7px 12px", boxShadow: "0 1px 6px #00000012" }}>
        Prototype only · no live FileLink data changes
      </div>
    </div>
  );
}
