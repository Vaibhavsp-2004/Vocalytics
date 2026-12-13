# Security Specification (Firestore Rules TDD)

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be read, created, updated, or deleted by the verified authenticated owner (`request.auth.uid == userId` and `request.auth.token.email_verified == true`).
2. All subcollections under `/users/{userId}` (`resumes`, `sessions`, `improvementPlans`, `exerciseLogs`) are strictly private to the parent owner `userId` and enforce `userId == request.auth.uid` on every document.
3. Document IDs (`userId`, `resumeId`, `sessionId`, `planId`, `logId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
4. `createdAt` is immutable once created and must equal `request.time` at creation.
5. All strings, maps, and arrays have strict type and size limits (`maxLength`, `size() <= MAX`).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/users/userA`.
2. Authenticated `userB` attempting to read `/users/userA`.
3. Authenticated `userB` attempting to create `/users/userA/sessions/sess1`.
4. Unverified email (`email_verified: false`) attempting to write `/users/userA`.
5. Identity spoofing: `userA` writing `/users/userA/sessions/sess1` with `userId: "userB"`.
6. Shadow field injection: `userA` creating `/users/userA` with extra key `isAdmin: true`.
7. Update-gap key injection: `userA` updating `/users/userA` attempting to change immutable `uid` or `createdAt`.
8. Type poisoning: `userA` setting `avgWpm: "fast"` instead of a number on `CoachingSession`.
9. Resource poisoning (ID): `userA` creating a session with ID `"a".repeat(200)` or containing `/` / `$`.
10. Resource poisoning (string): `userA` writing a `transcript` exceeding 20,000 characters.
11. Unbounded array attack: `userA` writing `pacingTimeline` with > 120 items.
12. Temporal spoofing: `userA` setting `createdAt` to a past timestamp instead of `request.time`.
