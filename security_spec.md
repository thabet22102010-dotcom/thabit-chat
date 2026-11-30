# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants

1. **Public Profile, Presence & 10-Digit Numeric ID Integrity**:
   - `/users/{userId}` stores only public display fields (`uid`, `displayName`, `photoURL`, `numericId`, `numericIdChangedAt`, `createdAt`, `updatedAt`) with zero email/PII fields.
   - `numericId` must strictly match `^[0-9]{10}$` (10 digits, never a URL) and can only be changed by the account owner at most once every 30 days (`numericIdChangedAt`), atomically swapping `/numericIds/{numericId}`.
   - `/presence/{userId}` restricts writes to `isOwner(userId)` and allows exact-ID `get` only (`allow list: if false`).

2. **Private Settings (Fixed App Name `ثابت شات`), Audio Settings, Blocks & FCM Isolation**:
   - `/users/{userId}/settings/{settingId}` (`notifications`, `app`, `audio`), `/users/{userId}/blocks/{blockedUid}`, `/users/{userId}/blockedServers/{serverId}`, `/users/{userId}/fcmTokens/{tokenId}`, `/users/{userId}/memberVolumes/{targetUid}`, `/users/{userId}/memes/{memeId}`, and `/users/{userId}/sounds/{soundId}` are strictly restricted to `isOwner(userId)` for all reads and writes.
   - `app` settings enforce `customAppName == 'ثابت شات' || customAppName == 'THABET - ثابت'` so branding cannot be altered by users.

3. **Strict Server Role Hierarchy (`owner` > `vip` > `member`)**:
   - **Owner**: Full control; ONLY Owner can permanently stop/suspend (`disabled: true`) or delete (`/servers/{serverId}`) the server, or grant/revoke VIP.
   - **VIP**: Can admit/remove/ban regular members, reset server settings/music/sounds, edit server profile/coverImage, manage channels/privacy/access requests, and manage server soundboard. VIP can NEVER delete or permanently stop the server and NEVER leave (`existing().role == 'member'`).
   - **Member**: Chat & Voice only.

4. **Private & Hidden Channels + Request Access Workflow**:
   - Channels carry `visibility` (`public`, `private`, `hidden`), `allowedUids`, and `privilegedUids`.
   - `hidden` channels are filtered out of `list`/`get` and unreadable (`messages`, `voiceParticipants`, `fileChunks`) for anyone except Owner, VIP (`privilegedUids`), and `allowedUids`.
   - `private` channels are visible in the channel list for members, while channel `messages`, `voiceParticipants`, and `fileChunks` require `canAccessChannel(serverId, channelId)`.
   - `/servers/{serverId}/channelAccessRequests/{requestId}` allows members to create `pending` requests for themselves, while ONLY Owner or VIP can approve/reject.

5. **Chunked Rich Media (<= 5 MB) & Voice Notes**:
   - `/servers/{serverId}/channels/{channelId}/fileChunks/{attachmentId}/chunks/{chunkIndex}` and `/directMessages/{dmId}/fileChunks/{attachmentId}/chunks/{chunkIndex}` validate total attachment size (`<= 5MB`), `senderId == request.auth.uid`, and channel/DM access permissions.

6. **Server Soundboard (<= 50 clips, <= 10s)**:
   - `/servers/{serverId}/sounds/{soundId}` restricts create/delete to Owner and VIP (`isServerPrivileged(serverId)`), capping `durationSec <= 10.1`.

7. **Private 1-on-1 Calls & "مجتمع صغير" (Mini-Community Calls)**:
   - `/privateCalls/{callId}` supports 2 to 8 `invitedUids`, with all signaling and reads restricted strictly to `invitedUids`.
