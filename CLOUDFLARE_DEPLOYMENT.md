# A G U LIBRARY — Cloudflare Pages deployment

This repository is a static HTML/CSS/JavaScript application backed by Supabase. The supplied live URL (`abbaumara391.github.io/A-G-U-LIBRARY`) is GitHub Pages, not Netlify. The existing Netlify integration is the admin digital-book publishing endpoint; this branch replaces that endpoint with a Cloudflare Pages Function while preparing the hosting move.

## Cloudflare Pages project settings

Create a Pages project connected to this GitHub repository:

- Repository: `abbaumara391/A-G-U-LIBRARY`
- Production branch: `main` (only after the preview branch has been tested)
- Build command: `exit 0`
- Build output directory: `.` (repository root)
- Root directory: `/`

The Pages Functions route is supplied by:

- `functions/publish-digital-book.js` → `POST /publish-digital-book`

Do not delete the old `netlify/` function until Cloudflare deployment and publishing have been tested successfully.

## Cloudflare environment variables and secrets

Configure these in the Pages project under Settings → Variables and Secrets.

Required for both Preview and Production:

- `SUPABASE_URL` — the existing Supabase project URL
- `SUPABASE_ANON_KEY` — the existing Supabase publishable/anon key
- `AGU_GITHUB_TOKEN` — encrypted secret; a fine-grained GitHub token restricted to this repository with Contents: Read and write

Publishing branch control:

- Preview environment: `AGU_BOOK_PUBLISH_BRANCH=v2-cleanup-cloudflare`
- Production environment: `AGU_BOOK_PUBLISH_BRANCH=main`

The function uses the environment value rather than trusting a branch name supplied by the browser. This keeps preview book publishing on the preview branch.

Never put `AGU_GITHUB_TOKEN` in `config.js`, HTML, JavaScript sent to the browser, or a public GitHub file. Do not use a Supabase service-role key here.

## Safe rollout order

1. Connect Cloudflare Pages to GitHub and deploy the `v2-cleanup-cloudflare` branch as a Preview deployment.
2. Add the Preview variables/secrets above.
3. Test the home page, authentication, student dashboard, admin dashboard, Supabase resource loading, file viewing, and admin digital-book publishing.
4. Confirm that preview publishing writes only to `v2-cleanup-cloudflare`.
5. Configure Production variables with `AGU_BOOK_PUBLISH_BRANCH=main`.
6. Only after all tests pass, set `main` as the production branch and move the public domain/hosting to Cloudflare Pages.
7. Keep GitHub Pages and the Netlify function available until the Cloudflare production site is verified. Remove old hosting configuration only after the cutover is confirmed.

## Data safety

The frontend uses the existing Supabase project and storage bucket. This migration does not require changing or deleting Supabase tables, users, records, or stored files. SQL migration files in the repository are reference/migration candidates only and must not be run as part of hosting deployment without a separate schema review and explicit approval.

## Repository cleanup notes

- Separate student/admin pages remain separate because they serve different authenticated roles.
- Digital textbooks under `Books/` are independent three-file book packages (`index.html`, `app.js`, `data.js`); they are content, not duplicate site versions.
- Unreferenced admin/student enhancement scripts are retained for now because they contain features not proven to be duplicated and use database tables that need verification.
- The unused `auth-enhancements.js` was removed after confirming the active authentication page already contains password-reset handling.


## Digital textbook publishing security

The administrator dashboard and Cloudflare publisher enforce a strict three-file textbook package:

- `index.html`
- `app.js`
- `data.js`

No extra files, nested file paths, or public/student upload route are accepted. The destination must be a subfolder of `Books/`. The entry file is `index.html`.

The Cloudflare publisher independently verifies the Supabase access token with the Supabase Auth user endpoint, requires the signed JWT `aal` claim to be `aal2`, and checks the authenticated user against `admin_users`. The dashboard MFA prompt is not treated as the sole security boundary.

The three files are written using Git blobs, one Git tree and one commit. The branch ref advances once after all three files have been prepared, avoiding partial three-file publication. The admin dashboard stores the textbook URL as a root-relative path (for example, `/Books/english-jss1/index.html`) so it remains valid on Preview and the stable Production domain. If a GitHub publish succeeds but the Supabase resource registration fails, retrying checks for the existing `folder_path` record and updates it rather than blindly inserting a duplicate.

The publisher only accepts same-origin browser requests. The preview deployment must have `AGU_BOOK_PUBLISH_BRANCH=v2-cleanup-cloudflare`; production must use `AGU_BOOK_PUBLISH_BRANCH=main`. Never set the production value in the Preview environment.

Upload limits: 1 MB per file and 4 MB per request. GitHub token remains a Cloudflare secret and must never be exposed in browser code.
