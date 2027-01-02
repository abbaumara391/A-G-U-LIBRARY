# A G U LIBRARY — AI publication approval integration (review only)

Status: PROPOSED — NOT DEPLOYED. This branch must not be merged into the GitHub Pages production branch until reviewed and explicitly approved.

## Non-negotiable rule
Every individual resource requires a fresh, explicit human approval before publication. Approval is bound to the exact content version/hash shown to the administrator. Any edit, replacement, file change, or metadata change invalidates that approval. Silence, previous approvals, batch approval, and general project approval are not permission.

## Existing production facts verified
- GitHub Pages repository: `abbaumara391/A-G-U-LIBRARY`.
- Supabase project: `tdmdvkdaccjyvajvzttz`.
- Existing `public.resources` is student-facing and has RLS policies for admin inserts/updates and eligible student reads.
- Existing `public.admin_users` is the administrator allowlist.
- Existing `public.is_agu_admin()` checks `auth.uid()` against `admin_users`.
- The existing admin JavaScript has an MFA gate based on Supabase Auth AAL2. Preserve it; do not weaken or replace it.
- Storage bucket `agu-library` is private. Existing student file access policy ties objects to published rows in `resources`. Do not put drafts in a path that can be resolved by a published row.

## Proposed architecture
1. **Drafts:** AI-generated text and metadata are held in a dedicated private draft store. Uploaded files use a separate private draft prefix or bucket. Drafts never create rows in `resources`.
2. **Fingerprint:** A trusted server-side component calculates SHA-256 over a canonical representation of all publication-relevant metadata, content and file identity. The hash is immutable for a given draft version.
3. **Review:** The existing admin dashboard displays the full draft, metadata, attachments and fingerprint. Admin must pass the existing MFA/AAL2 gate.
4. **Approve & publish:** A single explicit per-resource action calls a server-side transaction. It checks authenticated admin membership, AAL2, pending status, and exact expected fingerprint; then inserts into `resources`, marks the request published, and writes an audit event atomically.
5. **Reject:** A separate explicit action records the administrator and reason. Rejected drafts are not published.
6. **Edits:** Any content or metadata edit creates a new version and fingerprint and returns the item to pending. Prior approval cannot be reused.
7. **Audit:** Record draft creation, review, approval/publication, rejection, version changes and failures. Audit events are append-only to application roles.

## Critical security decisions
- Never expose a service-role key or privileged publishing credential in browser JavaScript or GitHub Pages.
- Do not rely on a hidden button, client-side flag, or JavaScript-only confirmation as authorization.
- The server must verify AAL2 and admin membership itself. Client UI checks are convenience only.
- Do not use the current direct upload-to-`resources` flow for AI drafts.
- The student-facing resources table remains the publication boundary.
- Keep draft file storage private. A draft file must not be reachable through the student resource download policy.
- Do not change existing RLS policies or existing Edge Functions until their complete implementation and dependencies have been reviewed.
- No automatic publish, scheduled publish, batch publish, or publish-on-validation.

## Implementation sequence
A. Review and approve the SQL schema and server-side function design.
B. Implement a private draft endpoint using a narrowly scoped server-side credential; never expose that credential to the browser.
C. Add the admin review queue and explicit per-item Approve & Publish / Reject controls, reusing the current AAL2 gate.
D. Add atomic publication and audit RPC/Edge Function with server-side checks.
E. Test using non-production data: unauthenticated user, student, admin without AAL2, admin with AAL2, stale fingerprint, edited draft, duplicate click, rejection, storage isolation, and rollback on failure.
F. Only after a separate approval, deploy database changes, deploy reviewed GitHub Pages code, and verify the live result.

## Not included / not authorised
- No production SQL or migration has been applied.
- No production Edge Function has been created or changed.
- No existing admin files have been modified.
- No website deployment or merge has occurred.
- No educational resource has been uploaded or published.
- No service-role key, admin password, MFA secret or token is requested or stored here.

## Review checklist before implementation
- Confirm whether the draft content should be stored as JSONB, private files, or both.
- Confirm maximum file sizes and accepted MIME types.
- Confirm canonical hash implementation and how draft versions are immutable.
- Confirm whether administrators should be able to edit drafts in the dashboard (editing must create a new version).
- Verify the exact student-facing resource field mapping and current upload behavior before wiring publication.
- Verify Edge Function JWT verification, admin checks, AAL2 claim handling, rate limits and audit retention.
