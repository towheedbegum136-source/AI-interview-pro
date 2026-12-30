# Security Specification — AI Interview Pro

## 1. Core Data Invariants
1. A candidate can only read, create, update, or delete their own private records (`users/{uid}`, `interviews`, `turns`, `reports`, `cvDocuments`, `careerPlans`, `supportTickets`).
2. Administrator access (`isAdmin()`) requires `request.auth != null`, `request.auth.token.email_verified == true`, AND either membership in `/admins/{uid}` or matching the verified bootstrapped admin email (`towheedbegum136@gmail.com`).
3. Candidates cannot self-assign `role: "admin"` on registration or escalate `role` / `status` during profile updates.
4. Interview turns require the parent `/interviews/{interviewId}` document to exist and belong to `request.auth.uid` (Master Gate).
5. Completed interviews (`status == 'completed'`) and published performance reports are locked against further non-admin edits (Terminal State Locking).
6. Audit logs (`/adminLogs`) are append-only by admins; updates and deletes are strictly forbidden.
7. Settings (`/settings/public` and `/settings/ai`) are writable only by verified administrators and never contain API keys or private secrets.
8. All timestamps (`createdAt`, `updatedAt`) match `request.time` on write (Temporal Integrity).

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Self-Role Escalation**: Candidate creates `/users/{uid}` with `role: "admin"`.
2. **Profile Role Tampering**: Candidate updates `/users/{uid}` changing `role` from `"candidate"` to `"admin"`.
3. **Cross-User PII Read**: Candidate A reads `/users/{uidB}`.
4. **Unverified Admin Spoof**: Token has `email: "towheedbegum136@gmail.com"` with `email_verified: false` reading `/adminLogs`.
5. **Shadow Field Injection**: Candidate creates `/interviews/{id}` with extra field `isBypassed: true`.
6. **ID Poisoning**: Creating `/interviews/{1500_char_invalid_id}`.
7. **Orphaned Turn Write**: Writing `/interviews/nonexistent/turns/t1`.
8. **Post-Completion Tampering**: Non-admin updates an interview whose existing `status == "completed"`.
9. **Blanket List Scraping**: Candidate runs unscoped `list` on `/interviews` or `/reports`.
10. **Non-Admin Settings Override**: Candidate writes to `/settings/public` changing `whatsappNumber`.
11. **Audit Log Deletion**: Admin attempts `delete` on `/adminLogs/{logId}`.
12. **Client Timestamp Forgery**: Candidate creates `/supportTickets/{id}` with backdated `createdAt`.
