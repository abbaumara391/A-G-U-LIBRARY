# A G U LIBRARY — Cloudflare Pages deployment

This repository is a static HTML/CSS/JavaScript application backed by the existing Supabase project. The student and administrator sites remain separate. Ordinary resources—including interactive textbook files saved as one self-contained .html file—are uploaded by an authorized administrator to the existing agu-library Supabase Storage bucket and registered in the existing resources table.

## Cloudflare Pages project settings

Create a Pages project connected to this GitHub repository:

- Repository: `abbaumara391/A-G-U-LIBRARY`
- Production branch: `main` (only after the preview branch has been tested)
- Build command: `exit 0`
- Build output directory: `.` (repository root)
- Root directory: `/`

HTML textbooks use the same administrator-only single-file upload flow as ordinary books. Choose Resource type Book, select the standalone .html file, and upload it. The file is stored in Supabase Storage; its resources row uses type=book and the existing folder_path field. The student resource viewer detects .html/.htm files and renders them as a webpage. No GitHub publishing token or Cloudflare publishing function is required for this workflow.

## Cloudflare environment variables and secrets

Configure these in the Pages project under Settings → Variables and Secrets.

Required for both Preview and Production:

- SUPABASE_URL — the existing Supabase project URL
- SUPABASE_ANON_KEY — the existing Supabase publishable/anon key

These values must match the existing Supabase project named AGU LIBRARY. Do not use a Supabase service-role key in frontend variables.

## Safe rollout order

1. Connect Cloudflare Pages to GitHub and deploy the `v2-cleanup-cloudflare` branch as a Preview deployment.
2. Add the Preview Supabase variables above, using the existing AGU LIBRARY project URL and public key.
3. Test the home page, authentication, separate student and admin dashboards, Supabase resource loading, ordinary PDF/image/video uploads, single-file HTML book upload, and student viewing of the HTML book.
4. Repeat the checks on Production only after Preview passes.
5. Keep the previous hosting available until the Cloudflare production site is verified. Remove old hosting configuration only after the cutover is confirmed.

## Data safety

The frontend uses the existing Supabase project and storage bucket. This migration does not require changing or deleting Supabase tables, users, records, or stored files. SQL migration files in the repository are reference/migration candidates only and must not be run as part of hosting deployment without a separate schema review and explicit approval.

## Repository cleanup notes

- Separate student/admin pages remain separate because they serve different authenticated roles.
- Digital textbooks under `Books/` are independent three-file book packages (`index.html`, `app.js`, `data.js`); they are content, not duplicate site versions.
- Unreferenced admin/student enhancement scripts are retained for now because they contain features not proven to be duplicated and use database tables that need verification.
- The unused `auth-enhancements.js` was removed after confirming the active authentication page already contains password-reset handling.


## HTML textbook upload and viewing

An interactive textbook is uploaded as one self-contained HTML file. Its CSS, JavaScript and textbook content are embedded in that file. In the administrator dashboard, select the ordinary Book resource type and upload the .html file using the existing Supabase Storage upload. The administrator dashboard remains the only upload interface.

The normal upload flow stores the file in the existing agu-library bucket and creates a row in the existing resources table using type=book and folder_path. Students open the resource through resource-viewer.html; HTML file extensions are rendered inside the viewer. Existing PDF, image, video, audio and document upload flows remain unchanged.

No database migration is required. Do not rename the Supabase project, bucket, tables, or existing columns. Do not merge the preview branch or alter production until end-to-end preview tests pass.
