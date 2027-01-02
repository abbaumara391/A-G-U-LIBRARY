# A G U LIBRARY — AI publication approval integration

Status: PREPARED FOR REVIEW — NOT DEPLOYED

## Non-negotiable publishing rule
Every publication requires a separate, explicit approval by a human A G U LIBRARY administrator. Approval is bound to the exact SHA-256 fingerprint of the reviewed draft. Any content or metadata change invalidates that approval. Silence, earlier approvals, and general project approval never count.

## Existing system findings
- The existing admin dashboard verifies membership in public.admin_users.
- The existing dashboard requires Supabase MFA assurance level AAL2 before protected admin work.
- The current resource uploader writes directly to public.resources. It must not be reused for AI drafts.
- Student resource access is based on published resource rows and authorised class progression.
- The existing agu-library storage bucket has policies for admin uploads and student access through published resources.

## Proposed flow
1. AI creates a draft request in a private draft area and uploads any attachments to a separate private storage bucket.
2. Draft metadata and content are stored in ai_publication_requests; the file is not inserted into public.resources.
3. An administrator opens the request in the MFA-protected dashboard and reviews its full content, file references, metadata and fingerprint.
4. The administrator explicitly approves or rejects that exact fingerprint. Approval is unavailable to the AI service identity.
5. A separate server-side publishing function verifies the authenticated administrator's JWT, admin membership, AAL2 assurance, approved status and unchanged fingerprint. It then publishes the resource and records the result atomically.
6. If the draft changes, it must be submitted and approved again.

## Required implementation before production
- Add a dashboard review queue and explicit Approve / Reject actions.
- Add a server-side draft submission endpoint authenticated only for the AI service.
- Add a server-side publish endpoint; never expose the service-role key to browser code.
- Enforce AAL2 and admin membership on the server, not merely in JavaScript.
- Keep draft storage private and ensure student-facing policies cannot read it.
- Add integration tests for changed-after-approval, non-admin, AAL1, duplicate publish, rejected draft, missing file and failed transaction.
- Verify the live site and student access after a separately approved deployment.

## Scope of this branch
This branch contains the database migration proposal only. It has not been applied to Supabase, merged to main, or deployed to GitHub Pages. It does not publish any educational content.
