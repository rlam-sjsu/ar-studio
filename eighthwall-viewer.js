const params = new URLSearchParams(window.location.search);
const modelUrl = params.get("model") || "";
const appKey = params.get("appKey") || "";
const modelTitle = params.get("title") || "GitHub AR model";
const startingScale = clampScale(params.get("scale") || "1");

const setupPanel = document.querySelector("#setupPanel");
const setupTitle = document.querySelector("#setupTitle");
const setupMessage = document.querySelector("#setupMessage");
const arHud = document.querySelector("#arHud");
const modelTitleElement = document.querySelector("#modelTitle");
const smallerButton = document.querySelector("#smallerButton");
const largerButton = document.querySelector("#largerButton");
const resetButton = document.querySelector("#resetButton");

let activeScale = startingScale;

function clampScale(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 1;
  return Math.min(Math.max(number, 0.05), 10);
}

function modelScaleValue(scale) {
  return `${scale} ${scale} ${scale}`;
}

function showSetup(title, message) {
  setupTitle.textContent = title;
  setupMessage.textContent = message;
  setupPanel.hidden = false;
  arHud.hidden = true;
}

function createEntity(tag, attributes = {}) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value === true) {
      element.setAttribute(key, "");
    } else if (value !== false && value != null) {
      element.setAttribute(key, String(value));
    }
  }
  return element;
}

function registerComponents() {
  if (!window.AFRAME || window.AFRAME.components["github-model-controls"]) {
    return;
  }

  window.AFRAME.registerComponent("github-model-controls", {
    init() {
      const model = this.el;
      const scene = model.sceneEl;
      const ground = scene.querySelector("#placementGround");
      const reticle = scene.querySelector("#placementReticle");
      const shadow = scene.querySelector("#modelShadow");

      model.addEventListener("model-loaded", () => {
        model.setAttribute("visible", "true");
      });

      ground.addEventListener("click", (event) => {
        const point = event.detail?.intersection?.point;
        if (!point) return;

        model.object3D.position.copy(point);
        reticle.object3D.position.copy(point);
        shadow.object3D.position.set(point.x, 0.01, point.z);
        reticle.setAttribute("visible", "true");
      });

      window.addEventListener("github-model-scale", (event) => {
        model.setAttribute("scale", modelScaleValue(event.detail.scale));
      });

      window.addEventListener("github-model-reset", () => {
        model.setAttribute("position", "0 0 -3");
        shadow.setAttribute("position", "0 0.01 -3");
        reticle.setAttribute("visible", "false");
      });
    },
  });
}

function buildScene() {
  registerComponents();
  modelTitleElement.textContent = modelTitle;
  setupPanel.hidden = true;
  arHud.hidden = false;

  const scene = createEntity("a-scene", {
    "device-orientation-permission-ui": "enabled: true",
    "landing-page": true,
    renderer: "colorManagement: true; physicallyCorrectLights: true; alpha: true",
    "xrextras-loading": true,
    "xrextras-runtime-error": true,
    "xrextras-tap-recenter": true,
    xrweb: "allowedDevices: any",
  });

  const assets = createEntity("a-assets");
  assets.append(
    createEntity("a-asset-item", {
      crossorigin: "anonymous",
      id: "githubModel",
      src: modelUrl,
    }),
  );

  const camera = createEntity("a-camera", {
    id: "camera",
    position: "0 1.6 0",
    raycaster: "objects: .cantap",
    cursor: "fuse: false; rayOrigin: mouse",
  });

  const model = createEntity("a-entity", {
    id: "sharedModel",
    "github-model-controls": true,
    "gltf-model": "#githubModel",
    position: "0 0 -3",
    rotation: "0 0 0",
    scale: modelScaleValue(activeScale),
    shadow: "receive: false",
    visible: "false",
  });

  const reticle = createEntity("a-ring", {
    id: "placementReticle",
    color: "#2a7769",
    radiusInner: "0.18",
    radiusOuter: "0.24",
    rotation: "-90 0 0",
    visible: "false",
  });

  const ground = createEntity("a-plane", {
    id: "placementGround",
    class: "cantap",
    height: "100",
    material: "transparent: true; opacity: 0",
    position: "0 0 0",
    rotation: "-90 0 0",
    width: "100",
  });

  const shadow = createEntity("a-circle", {
    id: "modelShadow",
    color: "#0f1f1d",
    material: "transparent: true; opacity: 0.22",
    position: "0 0.01 -3",
    radius: "0.75",
    rotation: "-90 0 0",
  });

  scene.append(
    assets,
    camera,
    createEntity("a-entity", {
      light: "type: ambient; intensity: 0.85",
    }),
    createEntity("a-entity", {
      light: "type: directional; intensity: 0.8; castShadow: true",
      position: "2 6 4",
    }),
    shadow,
    reticle,
    ground,
    model,
  );

  document.body.append(scene);
}

function load8thWall() {
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://apps.8thwall.com/xrweb?appKey=${encodeURIComponent(appKey)}`;
  script.onload = buildScene;
  script.onerror = () => {
    showSetup(
      "8th Wall could not load",
      "Check the App Key and confirm this domain is allowed in your 8th Wall project.",
    );
  };
  document.head.append(script);
}

function updateScale(nextScale) {
  activeScale = clampScale(nextScale);
  window.dispatchEvent(
    new CustomEvent("github-model-scale", {
      detail: { scale: activeScale },
    }),
  );
}

smallerButton.addEventListener("click", () => updateScale(activeScale * 0.85));
largerButton.addEventListener("click", () => updateScale(activeScale * 1.15));
resetButton.addEventListener("click", () => {
  activeScale = startingScale;
  updateScale(activeScale);
  window.dispatchEvent(new CustomEvent("github-model-reset"));
});

if (!modelUrl || !appKey) {
  showSetup(
    "Missing model or app key",
    "Open this page from a QR code generated by GitHub 8th Wall AR Studio.",
  );
} else {
  load8thWall();
}
