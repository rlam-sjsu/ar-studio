# GitHub AR QR Studio

A static GitHub Pages app for publishing a 3D model to a public GitHub repo,
generating a raw GitHub model URL, and printing a QR code that opens the model
in an AR-capable viewer.

## Deploy

Put these files at the root of a public GitHub repository and enable GitHub
Pages from the repository root:

- `index.html`
- `styles.css`
- `app.js`
- `.nojekyll`

The app is fully client-side. Visitors provide their own GitHub token in the
browser when uploading a model. Tokens are not stored by the app.

## Model Notes

- Use `.glb` for the most reliable one-file upload and mobile AR behavior.
- The model repository must be public for other visitors to load it from a QR
  scan without authentication.
- The browser upload flow is intended for files under 95 MB.
- A fine-grained GitHub token needs Contents write permission for the target
  repository.
