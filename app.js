const maxContentApiBytes = 95 * 1024 * 1024;
const githubApiVersion = "2026-03-10";

const elements = {
  appGrid: document.querySelector("#appGrid"),
  branch: document.querySelector("#branch"),
  copyButton: document.querySelector("#copyButton"),
  emptyState: document.querySelector("#emptyState"),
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

function viewerUrl(modelUrl, title) {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("model", modelUrl);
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
      message: `Add AR model ${file.name}`,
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

function renderViewer({ modelUrl, title, viewerFirst = false }) {
  elements.modelStage.innerHTML = "";

  const viewer = document.createElement("model-viewer");
  viewer.className = "model-viewer";
  viewer.setAttribute("alt", title);
  viewer.setAttribute("ar", "");
  viewer.setAttribute("ar-modes", "webxr scene-viewer quick-look");
  viewer.setAttribute("auto-rotate", "");
  viewer.setAttribute("camera-controls", "");
  viewer.setAttribute("exposure", "1");
  viewer.setAttribute("shadow-intensity", "0.8");
  viewer.setAttribute("src", modelUrl);
  viewer.setAttribute("touch-action", "pan-y");

  const arButton = document.createElement("button");
  arButton.className = "ar-button";
  arButton.slot = "ar-button";
  arButton.type = "button";
  arButton.textContent = "View in AR";
  viewer.append(arButton);

  elements.modelStage.append(viewer);

  currentShareUrl = viewerUrl(modelUrl, title);
  elements.shareLink.href = currentShareUrl;
  elements.shareLink.textContent = currentShareUrl;
  elements.qrImage.src = qrCodeUrl(currentShareUrl);
  elements.qrImage.alt = `QR code for ${title}`;
  elements.viewerActions.hidden = false;
  elements.qrBlock.hidden = false;

  elements.manualUrl.value = modelUrl;
  elements.title.value = title;
  elements.appGrid.classList.toggle("viewer-first", viewerFirst);
}

function buildManualViewer() {
  clearStatus();
  const modelUrl = elements.manualUrl.value.trim();
  const title = elements.title.value.trim() || "GitHub AR model";

  if (!modelUrl || !isModelUrl(modelUrl)) {
    setStatus("Paste a public raw GitHub .glb or .gltf URL.", "error");
    return;
  }

  renderViewer({ modelUrl, title });
  setStatus("Viewer link and QR code are ready.");
}

async function handleUpload(event) {
  event.preventDefault();
  clearStatus();

  if (!selectedFile) {
    setStatus("Choose a .glb or .gltf model file first.", "error");
    return;
  }

  if (!isSelectedFileReady()) {
    setStatus("This viewer expects a .glb or .gltf file for reliable AR.", "error");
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
    renderViewer({
      modelUrl: result.rawUrl,
      title: elements.title.value.trim() || selectedFile.name,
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

  if (model) {
    renderViewer({ modelUrl: model, title, viewerFirst: true });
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
