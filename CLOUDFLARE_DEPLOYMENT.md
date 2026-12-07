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
