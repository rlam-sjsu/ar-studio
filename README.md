# GitHub 8th Wall AR Studio

A static GitHub Pages app for publishing a 3D model to a public GitHub repo,
generating an 8th Wall viewer URL, and printing a QR code that opens the model
in an 8th Wall-powered AR scene.

## Deploy

Put these files at the root of a public GitHub repository and enable GitHub
Pages from the repository root:

- `index.html`
- `styles.css`
- `app.js`
- `viewer.html`
- `eighthwall-viewer.css`
- `eighthwall-viewer.js`
- `.nojekyll`

The app is fully client-side. Visitors provide their own GitHub token in the
browser when uploading a model. Tokens are not stored by the app.

## 8th Wall Setup

Create or open an 8th Wall project and copy its App Key from the 8th Wall
Console. Add the GitHub Pages domain for this repository to the project settings
so `viewer.html` can load the 8th Wall engine.

The generated QR code includes:

- The public raw GitHub model URL.
- The 8th Wall App Key.
- The model title and scale.

## Model Notes

- Use `.glb` for the most reliable one-file upload and mobile loading behavior.
- A `.gltf` file must be self-contained or its related files must also be
  available from GitHub with compatible relative paths.
- The model repository must be public for QR visitors to load the model without
  authentication.
- The browser upload flow is intended for files under 95 MB.
- A fine-grained GitHub token needs Contents write permission for the target
  repository.
