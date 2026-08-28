const maxContentApiBytes = 95 * 1024 * 1024;
const githubApiVersion = "2026-03-10";

const elements = {
  appGrid: document.querySelector("#appGrid"),
  appKey: document.querySelector("#appKey"),
  branch: document.querySelector("#branch"),
  copyButton: document.querySelector("#copyButton"),
  fileMeta: document.querySelector("#fileMeta"),
  fileName: document.querySelector("#fileName"),
  filePath: document.querySelector("#filePath"),
  fileReady: document.querySelector("#fileReady"),
  fileSize: document.querySelector("#fileSize"),
  folder: document.querySelector("#folder"),
  githubFileLink: document.querySelector("#githubFileLink"),
  manualButton: document.querySelector("#manualButton"),
  manualUrl: document.querySelector("#manualUrl"),
  modelFile: document.querySelector("#modelFile"),
  modelStage: document.querySelector("#modelStage"),
  owner: document.querySelector("#owner"),
  printButton: document.querySelector("#printButton"),
  qrBlock: document.querySelector("#qrBlock"),
  qrImage: document.querySelector("#qrImage"),
  repo: document.querySelector("#repo"),
  scale: document.querySelector("#scale"),
  shareLink: document.querySelector("#shareLink"),
  statusMessage: document.querySelector("#statusMessage"),
  title: document.querySelector("#title"),
  token: document.querySelector("#token"),
  uploadButton: document.querySelector("#uploadButton"),
  uploadForm: document.querySelector("#uploadForm"),
  viewerActions: document.querySelector("#viewerActions"),
};

let selectedFile = null;
let currentShareUrl = "";

function normalizeRepoPath(folder, filename) {
  const cleanFolder = folder
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean)
    .join("/");

  return cleanFolder ? `${cleanFolder}/${filename}` : filename;
}

function encodePathForRawUrl(path) {
  return path
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
}

function safeFileName(name) {
  const trimmed = name.trim().replace(/\s+/g, "-");
  return trimmed.replace(/[^a-zA-Z0-9._-]/g, "").replace(/-+/g, "-");
}

function bytesToSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function selectedPath() {
  if (!selectedFile) return "";
  const filename = safeFileName(selectedFile.name);
  return normalizeRepoPath(elements.folder.value, filename);
}

function isSelectedFileReady() {
  if (!selectedFile) return false;
  const name = selectedFile.name.toLowerCase();
  return name.endsWith(".glb") || name.endsWith(".gltf");
}

function isModelUrl(url) {
  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname.toLowerCase();
    return pathname.endsWith(".glb") || pathname.endsWith(".gltf");
  } catch {
    return false;
  }
}

function has8thWallKey(value) {
  return value.trim().length >= 4;
}

function cleanScale(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return "1";
  return String(Math.min(Math.max(parsed, 0.05), 10));
}

function setStatus(message, type = "success") {
  elements.statusMessage.textContent = message;
  elements.statusMessage.className = `status ${type}`;
  elements.statusMessage.hidden = false;
}

function clearStatus() {
  elements.statusMessage.hidden = true;
  elements.statusMessage.textContent = "";
  elements.statusMessage.className = "status";
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function readGitHubError(response) {
  try {
    const body = await response.json();
    return body.message || response.statusText;
  } catch {
    return response.statusText;
  }
}

function viewerUrl({ modelUrl, title, appKey, scale }) {
  const url = new URL("viewer.html", window.location.href);
  url.searchParams.set("model", modelUrl);
  url.searchParams.set("appKey", appKey);
  url.searchParams.set("scale", cleanScale(scale));

  if (title.trim()) {
    url.searchParams.set("title", title.trim());
  }

  return url.toString();
}

function qrCodeUrl(value) {
  const params = new URLSearchParams({
    size: "920x920",
    margin: "20",
    data: value,
  });

  return `https://api.qrserver.com/v1/create-qr-code/?${params.toString()}`;
}

async function uploadToGitHub({ token, owner, repo, branch, path, file }) {
  const apiPath = encodeURIComponent(path).replace(/%2F/g, "/");
  const endpoint = `https://api.github.com/repos/${encodeURIComponent(
    owner,
  )}/${encodeURIComponent(repo)}/contents/${apiPath}`;

  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": githubApiVersion,
  };

  let sha;
  const existing = await fetch(`${endpoint}?ref=${encodeURIComponent(branch)}`, {
    headers,
  });

  if (existing.ok) {
    const body = await existing.json();
    sha = body.sha;
  } else if (existing.status !== 404) {
    throw new Error(await readGitHubError(existing));
  }

  const content = await fileToBase64(file);
  const upload = await fetch(endpoint, {
    method: "PUT",
    headers,
    body: JSON.stringify({
      branch,
      content,
      message: `Add 8th Wall AR model ${file.name}`,
      sha,
    }),
  });

  if (!upload.ok) {
    throw new Error(await readGitHubError(upload));
  }

  const result = await upload.json();
  const commitSha = result.commit?.sha || branch;

  return {
    commitSha,
    htmlUrl:
      result.content?.html_url ||
      `https://github.com/${owner}/${repo}/blob/${commitSha}/${encodePathForRawUrl(
        path,
      )}`,
    rawUrl: `https://raw.githubusercontent.com/${owner}/${repo}/${commitSha}/${encodePathForRawUrl(
      path,
    )}`,
  };
}

function updateFileMeta() {
  if (!selectedFile) {
    elements.fileMeta.hidden = true;
    elements.fileName.textContent = "Choose a 3D model";
    return;
  }

  elements.fileName.textContent = selectedFile.name;
  elements.fileMeta.hidden = false;
  elements.fileSize.textContent = bytesToSize(selectedFile.size);
  elements.filePath.textContent = selectedPath();
  elements.fileReady.textContent = isSelectedFileReady() ? "Ready" : "Needs GLB/GLTF";
}

function renderLaunchCard({ modelUrl, title, appKey, scale, viewerFirst = false }) {
  const shareUrl = viewerUrl({ modelUrl, title, appKey, scale });

  elements.modelStage.innerHTML = `
    <div class="launch-card">
      <span>Ready for 8th Wall</span>
      <h3></h3>
      <p></p>
      <a rel="noreferrer" target="_blank">Open 8th Wall viewer</a>
    </div>
  `;

  const card = elements.modelStage.querySelector(".launch-card");
  card.querySelector("h3").textContent = title;
  card.querySelector("p").textContent = modelUrl;
  card.querySelector("a").href = shareUrl;

  currentShareUrl = shareUrl;
  elements.shareLink.href = currentShareUrl;
  elements.shareLink.textContent = currentShareUrl;
  elements.qrImage.src = qrCodeUrl(currentShareUrl);
  elements.qrImage.alt = `QR code for ${title}`;
  elements.viewerActions.hidden = false;
  elements.qrBlock.hidden = false;

  elements.manualUrl.value = modelUrl;
  elements.title.value = title;
  elements.appKey.value = appKey;
  elements.scale.value = cleanScale(scale);
  elements.appGrid.classList.toggle("viewer-first", viewerFirst);
}

function buildManualViewer() {
  clearStatus();
  const modelUrl = elements.manualUrl.value.trim();
  const title = elements.title.value.trim() || "GitHub AR model";
  const appKey = elements.appKey.value.trim();
  const scale = cleanScale(elements.scale.value);

  if (!modelUrl || !isModelUrl(modelUrl)) {
    setStatus("Paste a public raw GitHub .glb or .gltf URL.", "error");
    return;
  }

  if (!has8thWallKey(appKey)) {
    setStatus("Enter an 8th Wall App Key before creating the QR code.", "error");
    return;
  }

  renderLaunchCard({ modelUrl, title, appKey, scale });
  setStatus("8th Wall viewer link and QR code are ready.");
}

async function handleUpload(event) {
  event.preventDefault();
  clearStatus();

  if (!selectedFile) {
    setStatus("Choose a .glb or .gltf model file first.", "error");
    return;
  }

  if (!isSelectedFileReady()) {
    setStatus("8th Wall's A-Frame scene expects a .glb or self-contained .gltf.", "error");
    return;
  }

  if (selectedFile.size > maxContentApiBytes) {
    setStatus(
      "This file is too large for the simple GitHub file upload flow. Use Git LFS or a smaller optimized GLB.",
      "error",
    );
    return;
  }

  const token = elements.token.value.trim();
  const owner = elements.owner.value.trim();
  const repo = elements.repo.value.trim();
  const branch = elements.branch.value.trim();
  const appKey = elements.appKey.value.trim();
  const scale = cleanScale(elements.scale.value);

  if (!has8thWallKey(appKey)) {
    setStatus("Enter the 8th Wall App Key for the project that will run this viewer.", "error");
    return;
  }

  if (!token || !owner || !repo || !branch) {
    setStatus("Enter a GitHub token, owner, repository, and branch.", "error");
    return;
  }

  try {
    elements.uploadButton.disabled = true;
    elements.uploadButton.textContent = "Uploading...";
    setStatus("Uploading model to GitHub...");

    const result = await uploadToGitHub({
      token,
      owner,
      repo,
      branch,
      path: selectedPath(),
      file: selectedFile,
    });

    elements.githubFileLink.href = result.htmlUrl;
    elements.githubFileLink.hidden = false;
    renderLaunchCard({
      modelUrl: result.rawUrl,
      title: elements.title.value.trim() || selectedFile.name,
      appKey,
      scale,
    });
    setStatus(`Uploaded to GitHub at commit ${result.commitSha.slice(0, 7)}.`);
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Upload failed.", "error");
  } finally {
    elements.uploadButton.disabled = false;
    elements.uploadButton.textContent = "Upload and make QR";
  }
}

function initializeFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const model = params.get("model");
  const title = params.get("title") || "GitHub AR model";
  const appKey = params.get("appKey") || "";
  const scale = cleanScale(params.get("scale") || "1");

  if (model && appKey) {
    renderLaunchCard({ modelUrl: model, title, appKey, scale, viewerFirst: true });
  }
}

elements.modelFile.addEventListener("change", (event) => {
  selectedFile = event.target.files?.[0] || null;
  clearStatus();
  updateFileMeta();
});

elements.folder.addEventListener("input", updateFileMeta);
elements.uploadForm.addEventListener("submit", handleUpload);
elements.manualButton.addEventListener("click", buildManualViewer);
elements.printButton.addEventListener("click", () => window.print());
elements.copyButton.addEventListener("click", async () => {
  if (!currentShareUrl) return;
  await navigator.clipboard.writeText(currentShareUrl);
  setStatus("Viewer link copied.");
});

initializeFromUrl();
