# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants

1. **Public Profile & Permanent Immutable 10-Digit Numeric ID Integrity**:
   - `/users/{userId}` stores only public display fields (`uid`, `displayName`, `photoURL`, `numericId`, `createdAt`, `updatedAt`) with zero email/PII fields.
   - `numericId` must strictly match `^[0-9]{10}$` (10 digits, never a URL) and is permanently immutable once assigned (`!existing().keys().hasAny(['numericId']) || incoming().numericId == existing().numericId`).
   - Every claimed `numericId` must have a matching index record at `/numericIds/{numericId}` whose `uid == request.auth.uid`, enforced atomically via `existsAfter` / `getAfter` so no two users can hijack the same 10-digit ID, and `/numericIds/{numericId}` forbids both `update` and `delete`.

2. **Private Settings (Fixed App Name `THABET - ثابت`), Blocks, Personal Memes & Soundboard Isolation**:
   - `/users/{userId}/settings/{settingId}` (`notifications` or `app`), `/users/{userId}/blocks/{blockedUid}`, `/users/{userId}/memberVolumes/{targetUid}`, `/users/{userId}/memes/{memeId}`, and `/users/{userId}/sounds/{soundId}` are strictly restricted to `isOwner(userId)` for all reads and writes.
   - `app` settings mandate `customAppName == 'THABET - ثابت'`, preventing any user or admin from overriding the official app name.
   - Sound duration is strictly capped at `<= 10.1` seconds (`durationSec is number && durationSec > 0 && durationSec <= 10.1`) in both personal and server soundboards, preventing arbitrary long media uploads.

3. **Server Capacity, Owner Moderation & Voice Move Authority**:
   - Only verified server members can read server metadata, channels, messages, sounds, music bot state, and voice signaling docs (`isServerMember(serverId)`).
   - Server owner (`isServerOwner(serverId)`) exclusively controls `serverMuted`, `serverDeafened`, `pendingVoiceMoveChannelId`, `pendingVoiceMoveChannelName`, `pendingVoiceMoveNonce`, soft kicks (`kicked: true`), permanent bans (`/servers/{serverId}/bans/{uid}`), and voice participant disconnects (`delete`).
   - Non-owner members can never write `serverMuted`, `serverDeafened`, or initiate `pendingVoiceMove*` targeting other members; a member may only clear their own pending move fields (`== ''`) after executing a move.
   - Banned users (`exists(/servers/{serverId}/bans/{uid})`) cannot create `/members/{uid}` via invites or soft-kick rejoins.

4. **Server Soundboard (`/servers/{serverId}/sounds/{soundId}`) & Music Bot (`/servers/{serverId}/music/{docId}`)**:
   - Only current server members can list/get/create server sound clips (`durationSec <= 10.1`).
   - Only the server owner or the clip creator can delete a server sound clip.
   - `/servers/{serverId}/music/{docId}` (`docId == 'state'`) restricts reads and writes to verified members (`isServerMember(serverId)`), mandates valid `https://` or `http://` track URLs, caps the queue at 20 tracks, and enforces `requestedBy == request.auth.uid` on playback updates.

5. **Friendships, Direct Messages & Notifications**:
   - Friendships require an existing `/friendRequests/{pairId}` where `toUid == request.auth.uid`, atomically creating both `/friends` docs and deleting the request.
   - DM threads and messages are readable/writable exclusively by the two `participants`.

---

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)

1. **Numeric ID Mutation / Hijack (`users/{userA}` changing an already-assigned 10-digit ID)**:
   - Update `users/userA` with `{ numericId: "9876543210" }` when `existing().numericId` is already set -> **DENIED** (`incoming().numericId == existing().numericId`).
2. **Non-10-Digit Numeric ID Poisoning**:
   - Create `/numericIds/abc123` or `/numericIds/12345` -> **DENIED** (`isValidNumericId` regex `^[0-9]{10}$`).
3. **Oversized Soundboard Duration (> 10s)**:
   - Create `/users/{uid}/sounds/snd_1` or `/servers/{srv}/sounds/snd_1` with `{ durationSec: 12.5 }` -> **DENIED** (`durationSec <= 10.1`).
4. **Member Self-Unmute Against Server Moderation**:
   - Member updates `/servers/{srv}/members/{uid}` with `{ serverMuted: false }` -> **DENIED** (Tier 2 allows only `displayName`, `photoURL`, and clearing `pendingVoiceMove*`).
5. **Non-Owner Attempting Voice Move**:
   - Regular member updates `/servers/{srv}/members/{otherUid}` with `{ pendingVoiceMoveChannelId: "ch_2" }` -> **DENIED** (`isServerOwner` false).
6. **Overriding Fixed App Name (`THABET - ثابت`)**:
   - User writes `/users/{uid}/settings/app` with `{ customAppName: "CustomName" }` -> **DENIED** (`data.customAppName == 'THABET - ثابت'`).
7. **Banned User Rejoining Soft-Kicked Membership**:
   - Banned user attempts batch write to `/servers/{srv}/members/{uid}` -> **DENIED** (`!exists(.../bans/{uid})`).
8. **Cross-User Settings / Block Tampering**:
   - `userA` writes to `/users/userB/settings/app` or `/users/userB/blocks/userC` -> **DENIED** (`isOwner(userB)` false).
9. **XSS / JavaScript URL Injection in Server Music Bot**:
   - Member writes `/servers/{srv}/music/state` with `{ trackUrl: "javascript:alert(1)" }` -> **DENIED** (`trackUrl.matches('^https?://.*')`).
10. **Shadow Field Injection on Server Sound**:
    - Member creates `/servers/{srv}/sounds/snd_1` with extra `{ isFeatured: true }` -> **DENIED** (`hasOnly` check).
11. **Non-Member Controlling Server Music Bot or Uploading Sound**:
    - Non-member writes `/servers/{srv}/music/state` or `/servers/{srv}/sounds/snd_1` -> **DENIED** (`isServerMember` false).
12. **Reading Another User's Notifications or Private DM Messages**:
    - `userA` reads `/users/userB/notifications/n1` or `/directMessages/{dm_B_C}/messages/m1` -> **DENIED**.
