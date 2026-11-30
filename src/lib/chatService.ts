import type { User } from 'firebase/auth';
import {
  Timestamp,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  increment,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { base64ToBlob, type PreparedChunkedMedia } from './mediaUtils';
import type { ParsedMediaLink } from './musicUtils';
import {
  FIXED_APP_NAME,
  NUMERIC_ID_CHANGE_COOLDOWN_MS,
  VALIDATION_LIMITS,
  type AppSettings,
  type AudioSettings,
  type BlockCategory,
  type ChannelAccessRequest,
  type ChannelType,
  type ChannelVisibility,
  type ChatServer,
  type FriendRequest,
  type MemberRole,
  type MusicQueueItem,
  type NotificationSettings,
  type PrivateCall,
  type ServerInvite,
  type ServerMusicState,
  type TextChannel,
  type UserFriend,
  type UserMembership,
  type UserNotification,
  type UserProfile,
} from '../types/chat';

function generateSafeId(prefix: string, length = 12): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < length; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `${prefix}_${suffix}`;
}

export function generateTenDigitId(): string {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  let id = String((bytes[0] % 9) + 1); // First digit 1-9
  for (let i = 1; i < 10; i++) {
    id += String(bytes[i] % 10);
  }
  return id;
}

export function getPairId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('__');
}

export function generateInviteCode(length = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

export function extractInviteCode(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('://') || trimmed.includes('invite=')) {
      const url = new URL(trimmed.startsWith('http') ? trimmed : `https://example.com/${trimmed}`);
      const param = url.searchParams.get('invite');
      if (param) return param.trim();
    }
  } catch {
    // Fallback to raw code parsing
  }
  return trimmed.replace(/^.*invite=/, '').split('&')[0].trim();
}

const DIRECTIONAL_CHARS_RE = /[\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

export function normalizeIdentifierText(input: string): string {
  return input
    .replace(DIRECTIONAL_CHARS_RE, '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .trim();
}

export function isServerInviteInput(input: string): boolean {
  const normalized = normalizeIdentifierText(input);
  if (!normalized) return false;
  const hasProfileParam = /(?:^|[?&#/])(profile|uid|user)=/i.test(normalized);
  if (hasProfileParam) return false;
  return /(?:^|[?&#/])invite=/i.test(normalized);
}

export function extractProfileIdentifier(input: string): string {
  const normalized = normalizeIdentifierText(input);
  if (!normalized) return '';

  // 1. Check for a full URL (even if wrapped inside shared text)
  const urlMatch = normalized.match(/https?:\/\/\S+/i);
  const candidateUrlStr = urlMatch ? urlMatch[0] : normalized;

  if (
    candidateUrlStr.includes('://') ||
    /(?:profile|uid|user|id)=/i.test(candidateUrlStr) ||
    candidateUrlStr.includes('/profile/')
  ) {
    try {
      const normalizedUrl = candidateUrlStr.startsWith('http')
        ? candidateUrlStr
        : candidateUrlStr.startsWith('?')
        ? `https://example.com/${candidateUrlStr}`
        : `https://example.com/${candidateUrlStr.replace(/^\/+/, '')}`;
      const url = new URL(normalizedUrl);
      const queryValue =
        url.searchParams.get('profile') ||
        url.searchParams.get('uid') ||
        url.searchParams.get('user') ||
        url.searchParams.get('id');
      if (queryValue) {
        return normalizeIdentifierText(queryValue).replace(/[/#.,;!?]+$/, '');
      }
      if (url.hash && url.hash.includes('=')) {
        const hashQuery = url.hash.includes('?') ? url.hash.split('?')[1] : url.hash.replace(/^#\/?/, '');
        const hashParams = new URLSearchParams(hashQuery);
        const hashValue =
          hashParams.get('profile') ||
          hashParams.get('uid') ||
          hashParams.get('user') ||
          hashParams.get('id');
        if (hashValue) {
          return normalizeIdentifierText(hashValue).replace(/[/#.,;!?]+$/, '');
        }
      }
      const pathMatch = url.pathname.match(/\/profile\/([a-zA-Z0-9_-]+)/i);
      if (pathMatch?.[1]) {
        return normalizeIdentifierText(pathMatch[1]);
      }
    } catch {
      // Fallback below
    }
    const rawParamMatch = candidateUrlStr.match(/(?:profile|uid|user)=([a-zA-Z0-9_-]+)/i);
    if (rawParamMatch?.[1]) {
      return normalizeIdentifierText(rawParamMatch[1]);
    }
  }

  // 2. Strip common labels like "ID:", "ID ثابت:", "#", "@"
  const withoutLabel = normalized
    .replace(/^(?:id\s*ثابت|id|آي\s*دي|المعرف)\s*[:：\-]?\s*/i, '')
    .replace(/^[#@]+/, '')
    .trim();

  // 3. If user pasted a 10-digit ID with spaces or dashes (e.g. 1234-567-890), compact digits
  const digitsOnly = withoutLabel.replace(/[\s\-_]+/g, '');
  if (/^[0-9]{10}$/.test(digitsOnly)) {
    return digitsOnly;
  }

  return withoutLabel;
}

export function buildProfileLink(numericIdOrUid: string): string {
  return `${window.location.origin}/?profile=${encodeURIComponent(numericIdOrUid)}`;
}

export function safeDisplayName(user: User, profile?: UserProfile | null): string {
  const raw = (
    profile?.displayName ||
    user.displayName ||
    user.email?.split('@')[0] ||
    'مستخدم'
  ).trim();
  return raw.slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX_LEN) || 'مستخدم';
}

export function safePhotoURL(user: User, profile?: UserProfile | null): string {
  return (profile?.photoURL ?? user.photoURL ?? '').slice(0, VALIDATION_LIMITS.PHOTO_URL_MAX_LEN);
}

export function formatArabicDateTime(date: Date): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export function getNextNumericIdChangeDate(profile?: UserProfile | null): Date | null {
  const ts = profile?.numericIdChangedAt;
  if (!ts || typeof ts.toMillis !== 'function') return null;
  const nextMs = ts.toMillis() + NUMERIC_ID_CHANGE_COOLDOWN_MS;
  return nextMs > Date.now() ? new Date(nextMs) : null;
}

const inflightProfileSyncs = new Map<string, Promise<UserProfile>>();

async function getDocFresh(ref: ReturnType<typeof doc>) {
  try {
    return await getDocFromServer(ref);
  } catch {
    return await getDoc(ref);
  }
}

async function syncUserProfileInternal(user: User): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const fallbackName = safeDisplayName(user);
  const fallbackPhoto = safePhotoURL(user);

  try {
    const fallbackResult = await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);

      if (!snap.exists()) {
        let numericId = '';
        for (let attempt = 0; attempt < 15; attempt++) {
          const candidate = generateTenDigitId();
          const idxSnap = await tx.get(doc(db, 'numericIds', candidate));
          if (!idxSnap.exists()) {
            numericId = candidate;
            break;
          }
        }
        if (!numericId) {
          throw new Error('تعذّر تخصيص معرّف رقمي فريد حاليًا، حاول مجددًا.');
        }

        tx.set(doc(db, 'numericIds', numericId), {
          numericId,
          uid: user.uid,
          updatedAt: serverTimestamp(),
        });
        tx.set(userRef, {
          uid: user.uid,
          numericId,
          displayName: fallbackName,
          photoURL: fallbackPhoto,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return {
          uid: user.uid,
          numericId,
          displayName: fallbackName,
          photoURL: fallbackPhoto,
          createdAt: null,
          updatedAt: null,
        } satisfies UserProfile;
      }

      const existing = snap.data() as UserProfile;
      let numericId = existing.numericId;

      if (!numericId || !VALIDATION_LIMITS.NUMERIC_ID_PATTERN.test(numericId)) {
        let chosen = '';
        for (let attempt = 0; attempt < 15; attempt++) {
          const candidate = generateTenDigitId();
          const idxSnap = await tx.get(doc(db, 'numericIds', candidate));
          if (!idxSnap.exists()) {
            chosen = candidate;
            break;
          }
        }
        if (!chosen) {
          throw new Error('تعذّر تخصيص معرّف رقمي فريد حاليًا، حاول مجددًا.');
        }
        numericId = chosen;
        tx.set(doc(db, 'numericIds', numericId), {
          numericId,
          uid: user.uid,
          updatedAt: serverTimestamp(),
        });
        tx.update(userRef, {
          numericId,
          displayName: existing.displayName || fallbackName,
          photoURL: existing.photoURL ?? fallbackPhoto,
          updatedAt: serverTimestamp(),
        });
        return {
          ...existing,
          numericId,
          displayName: existing.displayName || fallbackName,
          photoURL: existing.photoURL ?? fallbackPhoto,
        };
      }

      // Ensure numericIds index exists for this user's numericId
      const idxRef = doc(db, 'numericIds', numericId);
      const idxSnap = await tx.get(idxRef);
      if (!idxSnap.exists()) {
        tx.set(idxRef, {
          numericId,
          uid: user.uid,
          updatedAt: serverTimestamp(),
        });
      }

      return existing;
    });

    // Confirm server snapshot after transaction commits so numericId is guaranteed persisted
    try {
      const serverSnap = await getDocFromServer(userRef);
      if (serverSnap.exists()) {
        const persisted = serverSnap.data() as UserProfile;
        if (persisted.numericId && VALIDATION_LIMITS.NUMERIC_ID_PATTERN.test(persisted.numericId)) {
          return persisted;
        }
      }
    } catch {
      // Transaction succeeded atomically against server; fall back to transaction payload
    }

    return fallbackResult;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function syncUserProfile(user: User): Promise<UserProfile> {
  const active = inflightProfileSyncs.get(user.uid);
  if (active) return active;

  const promise = syncUserProfileInternal(user).finally(() => {
    inflightProfileSyncs.delete(user.uid);
  });
  inflightProfileSyncs.set(user.uid, promise);
  return promise;
}

export async function checkNumericIdAvailability(params: {
  rawInput: string;
  currentUid: string;
  currentNumericId?: string;
}): Promise<{ available: boolean; normalized: string; reason?: string }> {
  const normalized = normalizeIdentifierText(params.rawInput).replace(/[\s\-_]+/g, '');
  if (!VALIDATION_LIMITS.NUMERIC_ID_PATTERN.test(normalized)) {
    return {
      available: false,
      normalized,
      reason: 'يجب أن يتكوّن المعرّف من 10 أرقام إنجليزية فقط.',
    };
  }
  if (params.currentNumericId && normalized === params.currentNumericId) {
    return {
      available: false,
      normalized,
      reason: 'هذا هو معرّفك الحالي بالفعل.',
    };
  }

  try {
    const snap = await getDocFresh(doc(db, 'numericIds', normalized));
    if (snap.exists() && snap.data().uid !== params.currentUid) {
      return {
        available: false,
        normalized,
        reason: 'هذا المعرّف مستعمل بالفعل عند مستخدم آخر، اختر رقمًا مختلفًا.',
      };
    }
    return { available: true, normalized };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `numericIds/${normalized}`);
  }
}

export async function changeUserNumericId(params: {
  user: User;
  newNumericIdInput: string;
  activeServerIds?: string[];
}): Promise<UserProfile> {
  const normalized = normalizeIdentifierText(params.newNumericIdInput).replace(/[\s\-_]+/g, '');
  if (!VALIDATION_LIMITS.NUMERIC_ID_PATTERN.test(normalized)) {
    throw new Error('يجب أن يتكوّن المعرّف الجديد من 10 أرقام فقط (بدون حروف أو رموز).');
  }

  const userRef = doc(db, 'users', params.user.uid);
  const newIdxRef = doc(db, 'numericIds', normalized);

  try {
    const result = await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('لم يتم العثور على ملفك الشخصي. يرجى إعادة تحميل الصفحة.');
      }

      const existing = userSnap.data() as UserProfile;
      if (existing.numericId === normalized) {
        throw new Error('هذا هو معرّفك الحالي بالفعل.');
      }

      const nextAllowed = getNextNumericIdChangeDate(existing);
      if (nextAllowed) {
        throw new Error(
          `يُسمح بتغيير المعرّف مرة واحدة كل 30 يومًا. موعد التغيير القادم: ${formatArabicDateTime(nextAllowed)}`
        );
      }

      const newIdxSnap = await tx.get(newIdxRef);
      if (newIdxSnap.exists() && newIdxSnap.data().uid !== params.user.uid) {
        throw new Error('هذا المعرّف مستعمل بالفعل عند مستخدم آخر، اختر رقمًا آخر.');
      }

      let oldIdxRef: ReturnType<typeof doc> | null = null;
      let shouldDeleteOldIdx = false;
      if (
        existing.numericId &&
        VALIDATION_LIMITS.NUMERIC_ID_PATTERN.test(existing.numericId) &&
        existing.numericId !== normalized
      ) {
        oldIdxRef = doc(db, 'numericIds', existing.numericId);
        const oldIdxSnap = await tx.get(oldIdxRef);
        shouldDeleteOldIdx = Boolean(oldIdxSnap.exists() && oldIdxSnap.data().uid === params.user.uid);
      }

      if (shouldDeleteOldIdx && oldIdxRef) {
        tx.delete(oldIdxRef);
      }

      tx.set(newIdxRef, {
        numericId: normalized,
        uid: params.user.uid,
        updatedAt: serverTimestamp(),
      });

      tx.update(userRef, {
        numericId: normalized,
        numericIdChangedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        ...existing,
        numericId: normalized,
      } satisfies UserProfile;
    });

    if (params.activeServerIds && params.activeServerIds.length > 0) {
      await Promise.all(
        params.activeServerIds.map((srvId) =>
          updateDoc(doc(db, 'servers', srvId, 'members', params.user.uid), {
            numericId: normalized,
          }).catch(() => {})
        )
      );
    }

    try {
      const freshSnap = await getDocFromServer(userRef);
      if (freshSnap.exists()) {
        return freshSnap.data() as UserProfile;
      }
    } catch {
      // Fallback to transaction result
    }
    return result;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('10 أرقام') ||
        error.message.includes('معرّفك الحالي') ||
        error.message.includes('كل 30 يومًا') ||
        error.message.includes('مستعمل بالفعل') ||
        error.message.includes('ملفك الشخصي'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.user.uid}`);
  }
}

export async function refreshFriendProfile(params: {
  uid: string;
  friend: UserFriend;
}): Promise<void> {
  const userSnap = await getDocFresh(doc(db, 'users', params.friend.uid));
  if (!userSnap.exists()) return;
  const fresh = userSnap.data() as UserProfile;
  const nextName = (fresh.displayName || params.friend.displayName).slice(
    0,
    VALIDATION_LIMITS.DISPLAY_NAME_MAX_LEN
  );
  const nextPhoto = (fresh.photoURL ?? params.friend.photoURL ?? '').slice(
    0,
    VALIDATION_LIMITS.PHOTO_URL_MAX_LEN
  );
  const nextNumeric = fresh.numericId || params.friend.numericId;

  if (
    nextNumeric !== params.friend.numericId ||
    nextName !== params.friend.displayName ||
    nextPhoto !== params.friend.photoURL
  ) {
    await updateDoc(doc(db, 'users', params.uid, 'friends', params.friend.uid), {
      ...(nextNumeric ? { numericId: nextNumeric } : {}),
      displayName: nextName,
      photoURL: nextPhoto,
    }).catch(() => {});
  }
}

export async function resolveUserTarget(rawInput: string): Promise<UserProfile | null> {
  if (isServerInviteInput(rawInput)) {
    return null;
  }
  const cleaned = extractProfileIdentifier(rawInput);
  if (!cleaned) return null;

  try {
    let targetUid = cleaned;
    const isNumericLookup = VALIDATION_LIMITS.NUMERIC_ID_PATTERN.test(cleaned);
    if (isNumericLookup) {
      const idxSnap = await getDocFresh(doc(db, 'numericIds', cleaned));
      if (!idxSnap.exists()) return null;
      targetUid = String(idxSnap.data().uid || '');
    }

    if (!targetUid || !VALIDATION_LIMITS.ID_PATTERN.test(targetUid)) {
      return null;
    }

    const userSnap = await getDocFresh(doc(db, 'users', targetUid));
    if (!userSnap.exists()) return null;
    const profile = userSnap.data() as UserProfile;
    if (isNumericLookup && profile.numericId && profile.numericId !== cleaned) {
      return null;
    }
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${cleaned}`);
  }
}

export async function updateAccountProfile(params: {
  user: User;
  displayName: string;
  photoURL: string;
  activeServerIds: string[];
}): Promise<void> {
  const cleanName = params.displayName.trim().slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX_LEN);
  if (!cleanName) {
    throw new Error('اسم العرض مطلوب.');
  }
  const cleanPhoto = params.photoURL.slice(0, VALIDATION_LIMITS.PHOTO_URL_MAX_LEN);
  const path = `users/${params.user.uid}`;

  try {
    await updateDoc(doc(db, 'users', params.user.uid), {
      displayName: cleanName,
      photoURL: cleanPhoto,
      updatedAt: serverTimestamp(),
    });

    await Promise.all(
      params.activeServerIds.map((srvId) =>
        updateDoc(doc(db, 'servers', srvId, 'members', params.user.uid), {
          displayName: cleanName,
          photoURL: cleanPhoto,
        }).catch(() => {})
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveAppSettings(params: {
  uid: string;
  settings: AppSettings;
}): Promise<void> {
  const path = `users/${params.uid}/settings/app`;
  const cleanBg = (params.settings.customBackgroundImage || '').slice(
    0,
    VALIDATION_LIMITS.BACKGROUND_IMAGE_MAX_LEN
  );
  const cleanPreset = (params.settings.backgroundPreset || 'default').slice(0, 40);
  const overlayOpacity = Math.max(
    0,
    Math.min(90, Math.round(Number(params.settings.backgroundOverlayOpacity ?? 35)))
  );

  try {
    await setDoc(doc(db, 'users', params.uid, 'settings', 'app'), {
      customAppName: FIXED_APP_NAME,
      backgroundPreset: cleanPreset,
      customBackgroundImage: cleanBg,
      backgroundOverlayOpacity: overlayOpacity,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function blockUser(params: {
  uid: string;
  target: {
    uid: string;
    numericId?: string;
    displayName: string;
    photoURL: string;
  };
  category: BlockCategory;
}): Promise<void> {
  if (params.target.uid === params.uid) {
    throw new Error('لا يمكنك حظر نفسك.');
  }
  const path = `users/${params.uid}/blocks/${params.target.uid}`;
  const blockRef = doc(db, 'users', params.uid, 'blocks', params.target.uid);

  try {
    const existing = await getDoc(blockRef);
    if (existing.exists()) {
      await deleteDoc(blockRef);
    }

    await setDoc(blockRef, {
      uid: params.target.uid,
      ...(params.target.numericId ? { numericId: params.target.numericId.slice(0, 10) } : {}),
      displayName:
        params.target.displayName.trim().slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX_LEN) || 'مستخدم',
      photoURL: (params.target.photoURL || '').slice(0, VALIDATION_LIMITS.PHOTO_URL_MAX_LEN),
      category: params.category,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function unblockUser(params: {
  uid: string;
  targetUid: string;
}): Promise<void> {
  const path = `users/${params.uid}/blocks/${params.targetUid}`;
  try {
    await deleteDoc(doc(db, 'users', params.uid, 'blocks', params.targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function setMemberVolumePreference(params: {
  uid: string;
  targetUid: string;
  volume: number;
}): Promise<void> {
  const path = `users/${params.uid}/memberVolumes/${params.targetUid}`;
  const clamped = Math.max(0, Math.min(200, Math.round(params.volume)));
  try {
    await setDoc(doc(db, 'users', params.uid, 'memberVolumes', params.targetUid), {
      targetUid: params.targetUid,
      volume: clamped,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addUserMeme(params: {
  uid: string;
  title: string;
  imageDataUrl: string;
  currentCount: number;
}): Promise<string> {
  if (params.currentCount >= VALIDATION_LIMITS.MAX_USER_MEMES) {
    throw new Error(`لقد وصلت للحد الأقصى للميمز (${VALIDATION_LIMITS.MAX_USER_MEMES} ميمز).`);
  }
  const cleanTitle = params.title.trim().slice(0, VALIDATION_LIMITS.MEDIA_TITLE_MAX_LEN) || 'ميم';
  if (
    !params.imageDataUrl ||
    params.imageDataUrl.length > VALIDATION_LIMITS.MEME_IMAGE_MAX_LEN
  ) {
    throw new Error('حجم صورة الميم يتجاوز الحد المسموح به.');
  }

  const memeId = generateSafeId('meme', 12);
  const path = `users/${params.uid}/memes/${memeId}`;
  try {
    await setDoc(doc(db, 'users', params.uid, 'memes', memeId), {
      id: memeId,
      title: cleanTitle,
      imageDataUrl: params.imageDataUrl,
      createdAt: serverTimestamp(),
    });
    return memeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserMeme(params: {
  uid: string;
  memeId: string;
}): Promise<void> {
  const path = `users/${params.uid}/memes/${params.memeId}`;
  try {
    await deleteDoc(doc(db, 'users', params.uid, 'memes', params.memeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addUserSound(params: {
  user: User;
  profile?: UserProfile | null;
  title: string;
  audioDataUrl: string;
  durationSec: number;
  currentCount: number;
}): Promise<string> {
  if (params.currentCount >= VALIDATION_LIMITS.MAX_USER_SOUNDS) {
    throw new Error(
      `لقد وصلت للحد الأقصى للمقاطع الصوتية (${VALIDATION_LIMITS.MAX_USER_SOUNDS} مقطعًا).`
    );
  }
  if (
    params.durationSec <= 0 ||
    params.durationSec > VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC + 0.05
  ) {
    throw new Error(
      `مدة المقطع الصوتي يجب ألا تتجاوز ${VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC} ثوانٍ.`
    );
  }
  if (
    !params.audioDataUrl ||
    params.audioDataUrl.length > VALIDATION_LIMITS.SOUND_AUDIO_MAX_LEN
  ) {
    throw new Error('حجم الملف الصوتي يتجاوز الحد المسموح به.');
  }

  const soundId = generateSafeId('snd', 12);
  const cleanTitle =
    params.title.trim().slice(0, VALIDATION_LIMITS.MEDIA_TITLE_MAX_LEN) || 'مقطع صوتي';
  const path = `users/${params.user.uid}/sounds/${soundId}`;

  try {
    await setDoc(doc(db, 'users', params.user.uid, 'sounds', soundId), {
      id: soundId,
      title: cleanTitle,
      audioDataUrl: params.audioDataUrl,
      durationSec: Number(params.durationSec.toFixed(2)),
      createdBy: params.user.uid,
      createdByName: safeDisplayName(params.user, params.profile),
      createdAt: serverTimestamp(),
    });
    return soundId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserSound(params: {
  uid: string;
  soundId: string;
}): Promise<void> {
  const path = `users/${params.uid}/sounds/${params.soundId}`;
  try {
    await deleteDoc(doc(db, 'users', params.uid, 'sounds', params.soundId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addServerSound(params: {
  serverId: string;
  user: User;
  profile?: UserProfile | null;
  title: string;
  audioDataUrl: string;
  durationSec: number;
  currentCount: number;
}): Promise<string> {
  if (params.currentCount >= VALIDATION_LIMITS.MAX_SERVER_SOUNDS) {
    throw new Error(
      `وصل السيرفر للحد الأقصى للمقاطع الصوتية (${VALIDATION_LIMITS.MAX_SERVER_SOUNDS} مقطعًا).`
    );
  }
  if (
    params.durationSec <= 0 ||
    params.durationSec > VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC + 0.05
  ) {
    throw new Error(
      `مدة المقطع الصوتي يجب ألا تتجاوز ${VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC} ثوانٍ.`
    );
  }
  if (
    !params.audioDataUrl ||
    params.audioDataUrl.length > VALIDATION_LIMITS.SOUND_AUDIO_MAX_LEN
  ) {
    throw new Error('حجم الملف الصوتي يتجاوز الحد المسموح به.');
  }

  const soundId = generateSafeId('ssnd', 12);
  const cleanTitle =
    params.title.trim().slice(0, VALIDATION_LIMITS.MEDIA_TITLE_MAX_LEN) || 'صوت السيرفر';
  const path = `servers/${params.serverId}/sounds/${soundId}`;

  try {
    await setDoc(doc(db, 'servers', params.serverId, 'sounds', soundId), {
      id: soundId,
      title: cleanTitle,
      audioDataUrl: params.audioDataUrl,
      durationSec: Number(params.durationSec.toFixed(2)),
      createdBy: params.user.uid,
      createdByName: safeDisplayName(params.user, params.profile),
      createdAt: serverTimestamp(),
    });
    return soundId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteServerSound(params: {
  serverId: string;
  soundId: string;
}): Promise<void> {
  const path = `servers/${params.serverId}/sounds/${params.soundId}`;
  try {
    await deleteDoc(doc(db, 'servers', params.serverId, 'sounds', params.soundId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createServer(params: {
  name: string;
  iconColor: string;
  user: User;
  profile?: UserProfile | null;
}): Promise<{
  serverId: string;
  channelId: string;
  inviteCode: string;
  server: ChatServer;
  membership: UserMembership;
  defaultChannel: TextChannel;
}> {
  const cleanName = params.name.trim().slice(0, VALIDATION_LIMITS.SERVER_NAME_MAX_LEN);
  if (!cleanName) {
    throw new Error('اسم السيرفر مطلوب');
  }
  const iconColor = VALIDATION_LIMITS.HEX_COLOR_PATTERN.test(params.iconColor)
    ? params.iconColor
    : '#5865F2';

  const serverId = generateSafeId('srv', 14);
  const channelId = generateSafeId('ch', 12);
  const inviteCode = generateInviteCode(10);
  const displayName = safeDisplayName(params.user, params.profile);
  const photoURL = safePhotoURL(params.user, params.profile);
  const validNumericId =
    params.profile?.numericId && VALIDATION_LIMITS.NUMERIC_ID_PATTERN.test(params.profile.numericId)
      ? params.profile.numericId
      : undefined;

  const batch = writeBatch(db);

  batch.set(doc(db, 'servers', serverId), {
    id: serverId,
    name: cleanName,
    iconColor,
    ownerId: params.user.uid,
    defaultInviteCode: inviteCode,
    maxMembers: VALIDATION_LIMITS.MAX_SERVER_MEMBERS,
    maxSounds: VALIDATION_LIMITS.MAX_SERVER_SOUNDS,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'servers', serverId, 'members', params.user.uid), {
    uid: params.user.uid,
    ...(validNumericId ? { numericId: validNumericId } : {}),
    displayName,
    photoURL,
    role: 'owner',
    joinedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', params.user.uid, 'memberships', serverId), {
    serverId,
    userId: params.user.uid,
    serverName: cleanName,
    serverIconColor: iconColor,
    role: 'owner',
    kicked: false,
    joinedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'servers', serverId, 'channels', channelId), {
    id: channelId,
    serverId,
    name: 'عام',
    description: 'القناة الرئيسية للدردشة والترحيب بالأعضاء',
    type: 'text',
    visibility: 'public',
    allowedUids: [params.user.uid],
    privilegedUids: [params.user.uid],
    messageCount: 0,
    createdBy: params.user.uid,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'invites', inviteCode), {
    code: inviteCode,
    serverId,
    serverName: cleanName,
    serverIconColor: iconColor,
    createdBy: params.user.uid,
    active: true,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    const nowTs = Timestamp.now();
    return {
      serverId,
      channelId,
      inviteCode,
      server: {
        id: serverId,
        name: cleanName,
        iconColor,
        ownerId: params.user.uid,
        defaultInviteCode: inviteCode,
        maxMembers: VALIDATION_LIMITS.MAX_SERVER_MEMBERS,
        maxSounds: VALIDATION_LIMITS.MAX_SERVER_SOUNDS,
        createdAt: nowTs,
      },
      membership: {
        serverId,
        userId: params.user.uid,
        serverName: cleanName,
        serverIconColor: iconColor,
        role: 'owner',
        kicked: false,
        joinedAt: nowTs,
      },
      defaultChannel: {
        id: channelId,
        serverId,
        name: 'عام',
        description: 'القناة الرئيسية للدردشة والترحيب بالأعضاء',
        type: 'text',
        visibility: 'public',
        allowedUids: [params.user.uid],
        privilegedUids: [params.user.uid],
        messageCount: 0,
        createdBy: params.user.uid,
        createdAt: nowTs,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `servers/${serverId}`);
  }
}

export async function createChannel(params: {
  serverId: string;
  name: string;
  description: string;
  type?: ChannelType;
  visibility?: ChannelVisibility;
  allowedUids?: string[];
  privilegedUids?: string[];
  user: User;
}): Promise<string> {
  const cleanName = params.name
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, VALIDATION_LIMITS.CHANNEL_NAME_MAX_LEN);
  if (!cleanName) {
    throw new Error('اسم القناة مطلوب');
  }
  const cleanDesc = params.description.trim().slice(0, VALIDATION_LIMITS.CHANNEL_DESC_MAX_LEN);
  const channelId = generateSafeId('ch', 12);
  const channelType: ChannelType = params.type === 'voice' ? 'voice' : 'text';
  const visibility: ChannelVisibility =
    params.visibility === 'private' || params.visibility === 'hidden' ? params.visibility : 'public';
  const allowedUids = Array.from(new Set([params.user.uid, ...(params.allowedUids || [])])).slice(0, 50);
  const privilegedUids = Array.from(new Set([params.user.uid, ...(params.privilegedUids || [])])).slice(0, 50);
  const path = `servers/${params.serverId}/channels/${channelId}`;

  try {
    await setDoc(doc(db, 'servers', params.serverId, 'channels', channelId), {
      id: channelId,
      serverId: params.serverId,
      name: cleanName,
      description: cleanDesc,
      type: channelType,
      visibility,
      allowedUids,
      privilegedUids,
      messageCount: 0,
      createdBy: params.user.uid,
      createdAt: serverTimestamp(),
    });
    return channelId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteChannel(params: {
  serverId: string;
  channelId: string;
}): Promise<void> {
  const path = `servers/${params.serverId}/channels/${params.channelId}`;
  try {
    await deleteDoc(doc(db, 'servers', params.serverId, 'channels', params.channelId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function uploadChannelFileChunks(params: {
  serverId: string;
  channelId: string;
  media: PreparedChunkedMedia;
  senderId: string;
}): Promise<void> {
  const { serverId, channelId, media, senderId } = params;
  // Write chunks in batches of up to 8 to keep payloads comfortably sized
  for (let i = 0; i < media.chunks.length; i += 8) {
    const batch = writeBatch(db);
    const slice = media.chunks.slice(i, i + 8);
    slice.forEach((chunkData, offset) => {
      const idx = i + offset;
      batch.set(
        doc(
          db,
          'servers',
          serverId,
          'channels',
          channelId,
          'fileChunks',
          media.attachmentId,
          'chunks',
          String(idx)
        ),
        {
          attachmentId: media.attachmentId,
          chunkIndex: idx,
          senderId,
          data: chunkData,
          createdAt: serverTimestamp(),
        }
      );
    });
    await batch.commit();
  }
}

async function uploadDmFileChunks(params: {
  dmId: string;
  media: PreparedChunkedMedia;
  senderId: string;
}): Promise<void> {
  const { dmId, media, senderId } = params;
  for (let i = 0; i < media.chunks.length; i += 8) {
    const batch = writeBatch(db);
    const slice = media.chunks.slice(i, i + 8);
    slice.forEach((chunkData, offset) => {
      const idx = i + offset;
      batch.set(
        doc(
          db,
          'directMessages',
          dmId,
          'fileChunks',
          media.attachmentId,
          'chunks',
          String(idx)
        ),
        {
          attachmentId: media.attachmentId,
          chunkIndex: idx,
          senderId,
          data: chunkData,
          createdAt: serverTimestamp(),
        }
      );
    });
    await batch.commit();
  }
}

const chunkedUrlCache = new Map<string, string>();

export async function loadChunkedAttachmentUrl(params: {
  scope: 'channel' | 'dm';
  serverId?: string;
  channelId?: string;
  dmId?: string;
  attachmentId: string;
  mime: string;
}): Promise<string> {
  const cacheKey = `${params.scope}:${params.serverId || ''}:${params.channelId || ''}:${params.dmId || ''}:${params.attachmentId}`;
  const cached = chunkedUrlCache.get(cacheKey);
  if (cached) return cached;

  const colRef =
    params.scope === 'channel'
      ? collection(
          db,
          'servers',
          params.serverId!,
          'channels',
          params.channelId!,
          'fileChunks',
          params.attachmentId,
          'chunks'
        )
      : collection(db, 'directMessages', params.dmId!, 'fileChunks', params.attachmentId, 'chunks');

  const snap = await getDocs(query(colRef, orderBy('chunkIndex', 'asc')));
  if (snap.empty) {
    throw new Error('تعذّر العثور على بيانات المرفق.');
  }
  const base64 = snap.docs.map((d) => String(d.data().data || '')).join('');
  const blob = base64ToBlob(base64, params.mime);
  const url = URL.createObjectURL(blob);
  chunkedUrlCache.set(cacheKey, url);
  return url;
}

export async function sendMessage(params: {
  serverId: string;
  channelId: string;
  text: string;
  user: User;
  profile?: UserProfile | null;
  memeUrl?: string;
  memeTitle?: string;
  soundUrl?: string;
  soundTitle?: string;
  soundDuration?: number;
  isBot?: boolean;
  mediaLinkUrl?: string;
  mediaLinkTitle?: string;
  attachment?: PreparedChunkedMedia;
  voiceNote?: { media: PreparedChunkedMedia; durationSec: number };
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, VALIDATION_LIMITS.MESSAGE_TEXT_MAX_LEN);
  const cleanMediaUrl =
    params.mediaLinkUrl && /^https?:\/\/.+/.test(params.mediaLinkUrl.trim())
      ? params.mediaLinkUrl.trim().slice(0, VALIDATION_LIMITS.MEDIA_LINK_MAX_LEN)
      : '';
  const hasMedia = Boolean(
    params.memeUrl || params.soundUrl || cleanMediaUrl || params.attachment || params.voiceNote
  );
  if (!cleanText && !hasMedia) return;

  if (params.attachment) {
    await uploadChannelFileChunks({
      serverId: params.serverId,
      channelId: params.channelId,
      media: params.attachment,
      senderId: params.user.uid,
    });
  }
  if (params.voiceNote) {
    await uploadChannelFileChunks({
      serverId: params.serverId,
      channelId: params.channelId,
      media: params.voiceNote.media,
      senderId: params.user.uid,
    });
  }

  const messageId = generateSafeId('msg', 16);
  const path = `servers/${params.serverId}/channels/${params.channelId}/messages/${messageId}`;
  const senderName = params.isBot
    ? 'بوت الموسيقى 🎵'
    : safeDisplayName(params.user, params.profile);
  const senderPhotoURL = safePhotoURL(params.user, params.profile);

  const summaryText =
    cleanText ||
    (params.voiceNote ? `رسالة صوتية (${params.voiceNote.durationSec} ث)` : '') ||
    (params.attachment
      ? params.attachment.mime.startsWith('image/')
        ? `صورة: ${params.attachment.name}`
        : `ملف: ${params.attachment.name}`
      : '') ||
    (params.memeTitle ? `ميم: ${params.memeTitle}` : '') ||
    (params.soundTitle ? `مقطع صوتي: ${params.soundTitle}` : '') ||
    (params.mediaLinkTitle ? `رابط: ${params.mediaLinkTitle}` : '') ||
    'مرفق';

  const batch = writeBatch(db);
  batch.set(
    doc(db, 'servers', params.serverId, 'channels', params.channelId, 'messages', messageId),
    {
      id: messageId,
      serverId: params.serverId,
      channelId: params.channelId,
      senderId: params.user.uid,
      senderName,
      senderPhotoURL,
      text: cleanText,
      ...(params.isBot ? { isBot: true } : {}),
      ...(cleanMediaUrl
        ? {
            mediaLinkUrl: cleanMediaUrl,
            ...(params.mediaLinkTitle
              ? {
                  mediaLinkTitle: params.mediaLinkTitle
                    .trim()
                    .slice(0, VALIDATION_LIMITS.MEDIA_LINK_TITLE_MAX_LEN),
                }
              : {}),
          }
        : {}),
      ...(params.memeUrl
        ? {
            memeUrl: params.memeUrl.slice(0, VALIDATION_LIMITS.MEME_IMAGE_MAX_LEN),
            ...(params.memeTitle
              ? { memeTitle: params.memeTitle.slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX_LEN) }
              : {}),
          }
        : {}),
      ...(params.soundUrl
        ? {
            soundUrl: params.soundUrl.slice(0, VALIDATION_LIMITS.SOUND_AUDIO_MAX_LEN),
            ...(params.soundTitle
              ? { soundTitle: params.soundTitle.slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX_LEN) }
              : {}),
            ...(params.soundDuration
              ? {
                  soundDuration: Math.min(
                    VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC,
                    Math.max(0.1, Number(params.soundDuration))
                  ),
                }
              : {}),
          }
        : {}),
      ...(params.attachment
        ? {
            attachmentId: params.attachment.attachmentId,
            attachmentName: params.attachment.name,
            attachmentMime: params.attachment.mime,
            attachmentSize: params.attachment.size,
            attachmentChunkCount: params.attachment.chunks.length,
          }
        : {}),
      ...(params.voiceNote
        ? {
            voiceNoteId: params.voiceNote.media.attachmentId,
            voiceNoteDuration: Math.min(
              VALIDATION_LIMITS.MAX_VOICE_NOTE_DURATION_SEC,
              Math.max(0.3, Number(params.voiceNote.durationSec))
            ),
            voiceNoteChunkCount: params.voiceNote.media.chunks.length,
            voiceNoteMime: params.voiceNote.media.mime,
          }
        : {}),
      createdAt: serverTimestamp(),
    }
  );

  batch.update(doc(db, 'servers', params.serverId, 'channels', params.channelId), {
    messageCount: increment(1),
    lastMessageAt: serverTimestamp(),
    lastMessageSenderId: params.user.uid,
    lastMessageSenderName: senderName,
    lastMessageText: summaryText.slice(0, VALIDATION_LIMITS.LAST_MESSAGE_TEXT_MAX_LEN),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMessage(params: {
  serverId: string;
  channelId: string;
  messageId: string;
}): Promise<void> {
  const path = `servers/${params.serverId}/channels/${params.channelId}/messages/${params.messageId}`;
  try {
    await deleteDoc(
      doc(db, 'servers', params.serverId, 'channels', params.channelId, 'messages', params.messageId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function lookupInvite(rawCode: string): Promise<ServerInvite | null> {
  const code = extractInviteCode(rawCode);
  if (
    !code ||
    code.length < VALIDATION_LIMITS.INVITE_CODE_MIN_LEN ||
    code.length > VALIDATION_LIMITS.INVITE_CODE_MAX_LEN ||
    !VALIDATION_LIMITS.ID_PATTERN.test(code)
  ) {
    return null;
  }

  const path = `invites/${code}`;
  try {
    const snap = await getDoc(doc(db, 'invites', code));
    if (!snap.exists()) return null;
    const data = snap.data() as ServerInvite;
    if (!data.active) return null;
    return data;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createNewInvite(params: {
  serverId: string;
  serverName: string;
  serverIconColor: string;
  isOwner: boolean;
  user: User;
}): Promise<string> {
  const code = generateInviteCode(10);
  const path = `invites/${code}`;

  const batch = writeBatch(db);
  batch.set(doc(db, 'invites', code), {
    code,
    serverId: params.serverId,
    serverName: params.serverName.slice(0, VALIDATION_LIMITS.SERVER_NAME_MAX_LEN),
    serverIconColor: params.serverIconColor,
    createdBy: params.user.uid,
    active: true,
    createdAt: serverTimestamp(),
  });

  if (params.isOwner) {
    batch.update(doc(db, 'servers', params.serverId), {
      defaultInviteCode: code,
    });
  }

  try {
    await batch.commit();
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function joinServerByInvite(params: {
  invite: ServerInvite;
  user: User;
  profile?: UserProfile | null;
}): Promise<string> {
  const { invite, user, profile } = params;
  const memberRef = doc(db, 'servers', invite.serverId, 'members', user.uid);
  const membershipRef = doc(db, 'users', user.uid, 'memberships', invite.serverId);
  const banRef = doc(db, 'servers', invite.serverId, 'bans', user.uid);
  const path = `servers/${invite.serverId}/members/${user.uid}`;

  try {
    const banSnap = await getDoc(banRef);
    if (banSnap.exists()) {
      throw new Error('تم حظرك نهائيًا من هذا السيرفر ولا يمكنك الانضمام إليه.');
    }

    const existingMember = await getDoc(memberRef);
    const existingIndex = await getDoc(membershipRef);

    if (existingMember.exists()) {
      if (!existingIndex.exists()) {
        await setDoc(membershipRef, {
          serverId: invite.serverId,
          userId: user.uid,
          serverName: invite.serverName,
          serverIconColor: invite.serverIconColor,
          role: (existingMember.data().role as MemberRole) || 'member',
          kicked: false,
          joinedAt: serverTimestamp(),
        });
      }
      return invite.serverId;
    }

    // Check 50-member capacity if accessible
    try {
      const membersSnap = await getDocs(collection(db, 'servers', invite.serverId, 'members'));
      if (membersSnap.size >= VALIDATION_LIMITS.MAX_SERVER_MEMBERS) {
        throw new Error(
          `عذرًا، وصل السيرفر إلى الحد الأقصى المسموح به (${VALIDATION_LIMITS.MAX_SERVER_MEMBERS} عضوًا).`
        );
      }
    } catch (capErr) {
      if (capErr instanceof Error && capErr.message.includes('الحد الأقصى')) {
        throw capErr;
      }
      // If member list read is restricted before joining, proceed safely
    }

    const batch = writeBatch(db);
    batch.set(memberRef, {
      uid: user.uid,
      ...(profile?.numericId ? { numericId: profile.numericId } : {}),
      displayName: safeDisplayName(user, profile),
      photoURL: safePhotoURL(user, profile),
      role: 'member',
      inviteCode: invite.code,
      joinedAt: serverTimestamp(),
    });

    if (existingIndex.exists()) {
      const wasKicked = existingIndex.data()?.kicked === true;
      batch.update(membershipRef, {
        ...(wasKicked ? { kicked: false } : {}),
        serverName: invite.serverName,
        serverIconColor: invite.serverIconColor,
      });
    } else {
      batch.set(membershipRef, {
        serverId: invite.serverId,
        userId: user.uid,
        serverName: invite.serverName,
        serverIconColor: invite.serverIconColor,
        role: 'member',
        kicked: false,
        joinedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return invite.serverId;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('حظرك') || error.message.includes('الحد الأقصى'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function rejoinKickedServer(params: {
  membership: UserMembership;
  user: User;
  profile?: UserProfile | null;
}): Promise<string> {
  const { membership, user, profile } = params;
  const serverId = membership.serverId;
  const memberRef = doc(db, 'servers', serverId, 'members', user.uid);
  const membershipRef = doc(db, 'users', user.uid, 'memberships', serverId);
  const banRef = doc(db, 'servers', serverId, 'bans', user.uid);
  const path = `servers/${serverId}/members/${user.uid}`;

  try {
    const banSnap = await getDoc(banRef);
    if (banSnap.exists()) {
      throw new Error('تم حظرك نهائيًا من هذا السيرفر.');
    }

    const batch = writeBatch(db);
    batch.set(memberRef, {
      uid: user.uid,
      ...(profile?.numericId ? { numericId: profile.numericId } : {}),
      displayName: safeDisplayName(user, profile),
      photoURL: safePhotoURL(user, profile),
      role: 'member',
      joinedAt: serverTimestamp(),
    });
    batch.update(membershipRef, {
      kicked: false,
    });
    await batch.commit();
    return serverId;
  } catch (error) {
    if (error instanceof Error && error.message.includes('حظرك')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setMemberModeration(params: {
  serverId: string;
  targetUid: string;
  serverMuted: boolean;
  serverDeafened: boolean;
  voiceChannelId?: string | null;
}): Promise<void> {
  const path = `servers/${params.serverId}/members/${params.targetUid}`;
  try {
    await updateDoc(doc(db, 'servers', params.serverId, 'members', params.targetUid), {
      serverMuted: params.serverMuted,
      serverDeafened: params.serverDeafened,
    });

    if (params.voiceChannelId) {
      try {
        await updateDoc(
          doc(
            db,
            'servers',
            params.serverId,
            'channels',
            params.voiceChannelId,
            'voiceParticipants',
            params.targetUid
          ),
          {
            serverMuted: params.serverMuted,
            serverDeafened: params.serverDeafened,
            ...(params.serverMuted || params.serverDeafened
              ? { isMuted: true, isSpeaking: false }
              : {}),
            ...(params.serverDeafened ? { isDeafened: true } : {}),
          }
        );
      } catch {
        // Ignore if participant already left the voice channel
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}



export async function disconnectMemberFromVoice(params: {
  serverId: string;
  targetUid: string;
  voiceChannelId: string;
}): Promise<void> {
  const path = `servers/${params.serverId}/channels/${params.voiceChannelId}/voiceParticipants/${params.targetUid}`;
  try {
    await deleteDoc(
      doc(
        db,
        'servers',
        params.serverId,
        'channels',
        params.voiceChannelId,
        'voiceParticipants',
        params.targetUid
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function moveMemberToVoiceChannel(params: {
  serverId: string;
  targetUid: string;
  targetChannelId: string;
  targetChannelName: string;
}): Promise<void> {
  const path = `servers/${params.serverId}/members/${params.targetUid}`;
  const nonce = generateSafeId('mv', 10);
  try {
    await updateDoc(doc(db, 'servers', params.serverId, 'members', params.targetUid), {
      pendingVoiceMoveChannelId: params.targetChannelId,
      pendingVoiceMoveChannelName: params.targetChannelName.slice(
        0,
        VALIDATION_LIMITS.CHANNEL_NAME_MAX_LEN
      ),
      pendingVoiceMoveNonce: nonce,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function clearPendingVoiceMove(params: {
  serverId: string;
  uid: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'servers', params.serverId, 'members', params.uid), {
      pendingVoiceMoveChannelId: '',
      pendingVoiceMoveChannelName: '',
      pendingVoiceMoveNonce: '',
    });
  } catch {
    // Ignore transient errors
  }
}

export async function softKickMember(params: {
  serverId: string;
  targetUid: string;
  voiceChannelId?: string | null;
}): Promise<void> {
  const path = `servers/${params.serverId}/members/${params.targetUid}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'servers', params.serverId, 'members', params.targetUid));
  batch.update(doc(db, 'users', params.targetUid, 'memberships', params.serverId), {
    kicked: true,
  });

  try {
    await batch.commit();
    if (params.voiceChannelId) {
      deleteDoc(
        doc(
          db,
          'servers',
          params.serverId,
          'channels',
          params.voiceChannelId,
          'voiceParticipants',
          params.targetUid
        )
      ).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function kickMemberFull(params: {
  serverId: string;
  targetUid: string;
  voiceChannelId?: string | null;
}): Promise<void> {
  const path = `servers/${params.serverId}/members/${params.targetUid}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'servers', params.serverId, 'members', params.targetUid));
  batch.delete(doc(db, 'users', params.targetUid, 'memberships', params.serverId));

  try {
    await batch.commit();
    if (params.voiceChannelId) {
      deleteDoc(
        doc(
          db,
          'servers',
          params.serverId,
          'channels',
          params.voiceChannelId,
          'voiceParticipants',
          params.targetUid
        )
      ).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function banMember(params: {
  serverId: string;
  targetUid: string;
  targetDisplayName: string;
  ownerUid: string;
  voiceChannelId?: string | null;
}): Promise<void> {
  const path = `servers/${params.serverId}/bans/${params.targetUid}`;
  const batch = writeBatch(db);
  batch.set(doc(db, 'servers', params.serverId, 'bans', params.targetUid), {
    uid: params.targetUid,
    displayName: params.targetDisplayName.slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX_LEN) || 'عضو',
    bannedBy: params.ownerUid,
    createdAt: serverTimestamp(),
  });
  batch.delete(doc(db, 'servers', params.serverId, 'members', params.targetUid));
  batch.delete(doc(db, 'users', params.targetUid, 'memberships', params.serverId));

  try {
    await batch.commit();
    if (params.voiceChannelId) {
      deleteDoc(
        doc(
          db,
          'servers',
          params.serverId,
          'channels',
          params.voiceChannelId,
          'voiceParticipants',
          params.targetUid
        )
      ).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function unbanMember(params: {
  serverId: string;
  targetUid: string;
}): Promise<void> {
  const path = `servers/${params.serverId}/bans/${params.targetUid}`;
  try {
    await deleteDoc(doc(db, 'servers', params.serverId, 'bans', params.targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function leaveServer(params: {
  serverId: string;
  uid: string;
}): Promise<void> {
  const path = `servers/${params.serverId}/members/${params.uid}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'servers', params.serverId, 'members', params.uid));
  batch.delete(doc(db, 'users', params.uid, 'memberships', params.serverId));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteServer(params: {
  serverId: string;
  uid: string;
}): Promise<void> {
  const path = `servers/${params.serverId}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'servers', params.serverId));
  batch.delete(doc(db, 'users', params.uid, 'memberships', params.serverId));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function removeStaleMembership(params: {
  serverId: string;
  uid: string;
}): Promise<void> {
  const path = `users/${params.uid}/memberships/${params.serverId}`;
  try {
    await deleteDoc(doc(db, 'users', params.uid, 'memberships', params.serverId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------------- Friends & Direct Messages ---------------- */

export async function sendFriendRequest(params: {
  targetInput: string;
  user: User;
  profile?: UserProfile | null;
}): Promise<void> {
  const rawTrimmed = params.targetInput.trim();
  if (!rawTrimmed) {
    throw new Error('يرجى إدخال آي دي الصديق (10 أرقام) أو رابط ملفه الشخصي.');
  }

  if (isServerInviteInput(rawTrimmed)) {
    throw new Error(
      'هذا رابط دعوة لسيرفر وليس رابط ملف شخصي. استخدم زر «الانضمام برابط دعوة» للانضمام إلى السيرفر.'
    );
  }

  const cleanedIdentifier = extractProfileIdentifier(rawTrimmed);
  if (
    !cleanedIdentifier ||
    (!VALIDATION_LIMITS.NUMERIC_ID_PATTERN.test(cleanedIdentifier) &&
      !VALIDATION_LIMITS.ID_PATTERN.test(cleanedIdentifier))
  ) {
    throw new Error(
      'صيغة الآي دي أو الرابط غير صالحة. أدخل آي دي مكون من 10 أرقام أو رابط الملف الشخصي الصحيح.'
    );
  }

  const targetProfile = await resolveUserTarget(rawTrimmed);
  if (!targetProfile) {
    throw new Error(
      'لم يتم العثور على مستخدم مسجّل بهذا الآي دي أو الرابط. تأكد من صحة الرقم أو اطلب من صديقك فتح التطبيق أولًا.'
    );
  }

  const cleanTargetUid = targetProfile.uid;
  if (cleanTargetUid === params.user.uid) {
    throw new Error('لا يمكنك إضافة نفسك كصديق.');
  }

  try {
    const blockCheck = await getDoc(doc(db, 'users', params.user.uid, 'blocks', cleanTargetUid));
    if (blockCheck.exists()) {
      throw new Error('هذا المستخدم موجود في قائمة الحظر لديك. قم بإلغاء الحظر أولًا.');
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('الحظر')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, `users/${params.user.uid}/blocks/${cleanTargetUid}`);
  }

  const friendRef = doc(db, 'users', params.user.uid, 'friends', cleanTargetUid);
  try {
    const existingFriend = await getDoc(friendRef);
    if (existingFriend.exists()) {
      throw new Error('هذا المستخدم موجود بالفعل في قائمة أصدقائك.');
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('أصدقائك')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, `users/${params.user.uid}/friends/${cleanTargetUid}`);
  }

  const requestId = getPairId(params.user.uid, cleanTargetUid);
  const requestRef = doc(db, 'friendRequests', requestId);
  try {
    const existingReq = await getDoc(requestRef);
    if (existingReq.exists()) {
      const reqData = existingReq.data() as FriendRequest;
      if (reqData.fromUid === params.user.uid) {
        throw new Error('تم إرسال طلب صداقة لهذا المستخدم مسبقًا وهو بانتظار القبول.');
      }
      throw new Error('لديك طلب صداقة وارد من هذا المستخدم بالفعل، يمكنك قبوله من قائمة الطلبات.');
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('مسبقًا') || error.message.includes('بالفعل'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, `friendRequests/${requestId}`);
  }

  const fromName = safeDisplayName(params.user, params.profile);
  const fromPhotoURL = safePhotoURL(params.user, params.profile);
  const safeToName =
    (targetProfile.displayName || 'مستخدم').trim().slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX_LEN) ||
    'مستخدم';
  const safeToPhoto = (targetProfile.photoURL || '').slice(0, VALIDATION_LIMITS.PHOTO_URL_MAX_LEN);
  const notifId = generateSafeId('ntf', 14);

  const batch = writeBatch(db);
  batch.set(requestRef, {
    id: requestId,
    fromUid: params.user.uid,
    fromName,
    fromPhotoURL,
    toUid: cleanTargetUid,
    toName: safeToName,
    toPhotoURL: safeToPhoto,
    status: 'pending',
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', cleanTargetUid, 'notifications', notifId), {
    id: notifId,
    recipientId: cleanTargetUid,
    type: 'friend_request',
    title: 'طلب صداقة جديد',
    body: `أرسل لك ${fromName} طلب صداقة`.slice(0, 240),
    fromUid: params.user.uid,
    fromName,
    fromPhotoURL,
    dmId: requestId,
    read: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `friendRequests/${requestId}`);
  }
}

export async function acceptFriendRequest(params: {
  request: FriendRequest;
  user: User;
  profile?: UserProfile | null;
}): Promise<string> {
  const { request, user, profile } = params;
  const dmId = request.id;
  const myName = safeDisplayName(user, profile);
  const myPhotoURL = safePhotoURL(user, profile);
  const safeFromName =
    (request.fromName || 'مستخدم').trim().slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX_LEN) ||
    'مستخدم';
  const safeFromPhoto = (request.fromPhotoURL || '').slice(0, VALIDATION_LIMITS.PHOTO_URL_MAX_LEN);

  // Fetch sender profile to capture their 10-digit numericId if present
  let senderNumericId: string | undefined;
  try {
    const senderSnap = await getDoc(doc(db, 'users', request.fromUid));
    if (senderSnap.exists()) {
      senderNumericId = (senderSnap.data() as UserProfile).numericId;
    }
  } catch {
    // Ignore
  }

  const dmRef = doc(db, 'directMessages', dmId);
  let dmExists = false;
  try {
    const dmSnap = await getDoc(dmRef);
    dmExists = dmSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `directMessages/${dmId}`);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', user.uid, 'friends', request.fromUid), {
    uid: request.fromUid,
    ...(senderNumericId ? { numericId: senderNumericId } : {}),
    displayName: safeFromName,
    photoURL: safeFromPhoto,
    dmId,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', request.fromUid, 'friends', user.uid), {
    uid: user.uid,
    ...(profile?.numericId ? { numericId: profile.numericId } : {}),
    displayName: myName,
    photoURL: myPhotoURL,
    dmId,
    createdAt: serverTimestamp(),
  });

  if (!dmExists) {
    batch.set(dmRef, {
      id: dmId,
      participants: [user.uid, request.fromUid].sort(),
      messageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.delete(doc(db, 'friendRequests', request.id));

  try {
    await batch.commit();
    return dmId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/friends/${request.fromUid}`);
  }
}

export async function declineOrCancelFriendRequest(requestId: string): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'friendRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function removeFriend(params: {
  uid: string;
  friendUid: string;
}): Promise<void> {
  const path = `users/${params.uid}/friends/${params.friendUid}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', params.uid, 'friends', params.friendUid));
  batch.delete(doc(db, 'users', params.friendUid, 'friends', params.uid));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function ensureDirectMessageThread(params: {
  uid: string;
  friendUid: string;
}): Promise<string> {
  const dmId = getPairId(params.uid, params.friendUid);
  const dmRef = doc(db, 'directMessages', dmId);
  try {
    const snap = await getDoc(dmRef);
    if (!snap.exists()) {
      await setDoc(dmRef, {
        id: dmId,
        participants: [params.uid, params.friendUid].sort(),
        messageCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return dmId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `directMessages/${dmId}`);
  }
}

export async function sendDirectMessage(params: {
  dmId: string;
  recipientUid: string;
  text: string;
  user: User;
  profile?: UserProfile | null;
  memeUrl?: string;
  memeTitle?: string;
  soundUrl?: string;
  soundTitle?: string;
  soundDuration?: number;
  attachment?: PreparedChunkedMedia;
  voiceNote?: { media: PreparedChunkedMedia; durationSec: number };
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, VALIDATION_LIMITS.MESSAGE_TEXT_MAX_LEN);
  const hasMedia = Boolean(
    params.memeUrl || params.soundUrl || params.attachment || params.voiceNote
  );
  if (!cleanText && !hasMedia) return;

  if (params.attachment) {
    await uploadDmFileChunks({
      dmId: params.dmId,
      media: params.attachment,
      senderId: params.user.uid,
    });
  }
  if (params.voiceNote) {
    await uploadDmFileChunks({
      dmId: params.dmId,
      media: params.voiceNote.media,
      senderId: params.user.uid,
    });
  }

  const messageId = generateSafeId('dm', 16);
  const notifId = generateSafeId('ntf', 14);
  const senderName = safeDisplayName(params.user, params.profile);
  const senderPhotoURL = safePhotoURL(params.user, params.profile);
  const path = `directMessages/${params.dmId}/messages/${messageId}`;

  const summaryText =
    cleanText ||
    (params.voiceNote ? `رسالة صوتية (${params.voiceNote.durationSec} ث)` : '') ||
    (params.attachment
      ? params.attachment.mime.startsWith('image/')
        ? `صورة: ${params.attachment.name}`
        : `ملف: ${params.attachment.name}`
      : '') ||
    (params.memeTitle ? `ميم: ${params.memeTitle}` : '') ||
    (params.soundTitle ? `مقطع صوتي: ${params.soundTitle}` : '') ||
    'مرفق';

  const batch = writeBatch(db);
  batch.set(doc(db, 'directMessages', params.dmId, 'messages', messageId), {
    id: messageId,
    dmId: params.dmId,
    senderId: params.user.uid,
    senderName,
    senderPhotoURL,
    text: cleanText,
    ...(params.memeUrl
      ? {
          memeUrl: params.memeUrl.slice(0, VALIDATION_LIMITS.MEME_IMAGE_MAX_LEN),
          ...(params.memeTitle
            ? { memeTitle: params.memeTitle.slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX_LEN) }
            : {}),
        }
      : {}),
    ...(params.soundUrl
      ? {
          soundUrl: params.soundUrl.slice(0, VALIDATION_LIMITS.SOUND_AUDIO_MAX_LEN),
          ...(params.soundTitle
            ? { soundTitle: params.soundTitle.slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX_LEN) }
            : {}),
          ...(params.soundDuration
            ? {
                soundDuration: Math.min(
                  VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC,
                  Math.max(0.1, Number(params.soundDuration))
                ),
              }
            : {}),
        }
      : {}),
    ...(params.attachment
      ? {
          attachmentId: params.attachment.attachmentId,
          attachmentName: params.attachment.name,
          attachmentMime: params.attachment.mime,
          attachmentSize: params.attachment.size,
          attachmentChunkCount: params.attachment.chunks.length,
        }
      : {}),
    ...(params.voiceNote
      ? {
          voiceNoteId: params.voiceNote.media.attachmentId,
          voiceNoteDuration: Math.min(
            VALIDATION_LIMITS.MAX_VOICE_NOTE_DURATION_SEC,
            Math.max(0.3, Number(params.voiceNote.durationSec))
          ),
          voiceNoteChunkCount: params.voiceNote.media.chunks.length,
          voiceNoteMime: params.voiceNote.media.mime,
        }
      : {}),
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'directMessages', params.dmId), {
    messageCount: increment(1),
    lastMessageText: summaryText.slice(0, VALIDATION_LIMITS.LAST_MESSAGE_TEXT_MAX_LEN),
    lastMessageSenderId: params.user.uid,
    lastMessageSenderName: senderName,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', params.recipientUid, 'notifications', notifId), {
    id: notifId,
    recipientId: params.recipientUid,
    type: 'dm_message',
    title: `رسالة خاصة من ${senderName}`.slice(0, 120),
    body: summaryText.slice(0, 240),
    fromUid: params.user.uid,
    fromName: senderName,
    fromPhotoURL: senderPhotoURL,
    dmId: params.dmId,
    read: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteDirectMessage(params: {
  dmId: string;
  messageId: string;
}): Promise<void> {
  const path = `directMessages/${params.dmId}/messages/${params.messageId}`;
  try {
    await deleteDoc(doc(db, 'directMessages', params.dmId, 'messages', params.messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function inviteFriendToServer(params: {
  friendUid: string;
  membership: UserMembership;
  user: User;
  profile?: UserProfile | null;
}): Promise<void> {
  const { friendUid, membership, user, profile } = params;
  const serverPath = `servers/${membership.serverId}`;
  let inviteCode = '';

  try {
    const serverSnap = await getDoc(doc(db, 'servers', membership.serverId));
    if (serverSnap.exists()) {
      const code = serverSnap.data().defaultInviteCode as string | undefined;
      if (code) {
        const invSnap = await getDoc(doc(db, 'invites', code));
        if (invSnap.exists() && invSnap.data().active) {
          inviteCode = code;
        }
      }
    }

    if (!inviteCode) {
      inviteCode = await createNewInvite({
        serverId: membership.serverId,
        serverName: membership.serverName,
        serverIconColor: membership.serverIconColor,
        isOwner: membership.role === 'owner',
        user,
      });
    }

    const notifId = generateSafeId('ntf', 14);
    const senderName = safeDisplayName(user, profile);
    const senderPhotoURL = safePhotoURL(user, profile);

    await setDoc(doc(db, 'users', friendUid, 'notifications', notifId), {
      id: notifId,
      recipientId: friendUid,
      type: 'server_invite',
      title: `دعوة إلى سيرفر ${membership.serverName}`.slice(0, 120),
      body: `دعاك ${senderName} للانضمام إلى سيرفر "${membership.serverName}"`.slice(0, 240),
      fromUid: user.uid,
      fromName: senderName,
      fromPhotoURL: senderPhotoURL,
      serverId: membership.serverId,
      serverName: membership.serverName.slice(0, VALIDATION_LIMITS.SERVER_NAME_MAX_LEN),
      serverIconColor: membership.serverIconColor,
      inviteCode,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, serverPath);
  }
}

/* ---------------- Notifications & Read States ---------------- */

export async function markNotificationRead(params: {
  uid: string;
  notifId: string;
}): Promise<void> {
  const path = `users/${params.uid}/notifications/${params.notifId}`;
  try {
    await updateDoc(doc(db, 'users', params.uid, 'notifications', params.notifId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(params: {
  uid: string;
  notifIds: string[];
}): Promise<void> {
  if (params.notifIds.length === 0) return;
  const batch = writeBatch(db);
  for (const id of params.notifIds.slice(0, 100)) {
    batch.update(doc(db, 'users', params.uid, 'notifications', id), { read: true });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.uid}/notifications`);
  }
}

export async function deleteNotification(params: {
  uid: string;
  notifId: string;
}): Promise<void> {
  const path = `users/${params.uid}/notifications/${params.notifId}`;
  try {
    await deleteDoc(doc(db, 'users', params.uid, 'notifications', params.notifId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveNotificationSettings(params: {
  uid: string;
  settings: NotificationSettings;
}): Promise<void> {
  const path = `users/${params.uid}/settings/notifications`;
  try {
    await setDoc(doc(db, 'users', params.uid, 'settings', 'notifications'), {
      enableServerMessages: Boolean(params.settings.enableServerMessages),
      enableDirectMessages: Boolean(params.settings.enableDirectMessages),
      enableFriendRequests: Boolean(params.settings.enableFriendRequests),
      enableServerInvites: Boolean(params.settings.enableServerInvites),
      enableBrowserNotifications: Boolean(params.settings.enableBrowserNotifications),
      mutedServerIds: params.settings.mutedServerIds.slice(0, VALIDATION_LIMITS.MAX_MUTED_SERVERS),
      mutedChannelIds: params.settings.mutedChannelIds.slice(0, VALIDATION_LIMITS.MAX_MUTED_CHANNELS),
      mutedDmIds: params.settings.mutedDmIds.slice(0, VALIDATION_LIMITS.MAX_MUTED_DMS),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markTargetRead(params: {
  uid: string;
  targetId: string;
  lastReadCount: number;
}): Promise<void> {
  const path = `users/${params.uid}/readStates/${params.targetId}`;
  try {
    await setDoc(doc(db, 'users', params.uid, 'readStates', params.targetId), {
      targetId: params.targetId,
      lastReadCount: Math.max(0, params.lastReadCount),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/* ---------------- Synchronized Server Music Bot ---------------- */

export async function playOrQueueServerMusic(params: {
  serverId: string;
  user: User;
  profile?: UserProfile | null;
  media: ParsedMediaLink;
  playImmediately?: boolean;
}): Promise<{ status: 'playing' | 'queued'; queueLength: number }> {
  const path = `servers/${params.serverId}/music/state`;
  const musicRef = doc(db, 'servers', params.serverId, 'music', 'state');
  const requesterName = safeDisplayName(params.user, params.profile);

  try {
    const snap = await getDoc(musicRef);
    const current = snap.exists() ? (snap.data() as ServerMusicState) : null;
    const hasCurrentTrack = Boolean(
      current && current.sourceType !== 'none' && current.trackUrl
    );

    if (params.playImmediately || !hasCurrentTrack) {
      await setDoc(musicRef, {
        id: 'state',
        serverId: params.serverId,
        trackUrl: params.media.url,
        trackTitle: params.media.title,
        sourceType: params.media.sourceType,
        ...(params.media.youtubeVideoId
          ? { youtubeVideoId: params.media.youtubeVideoId }
          : {}),
        isPlaying: true,
        requestedBy: params.user.uid,
        requestedByName: requesterName,
        queue: current?.queue || [],
        updatedAt: serverTimestamp(),
      });
      return { status: 'playing', queueLength: current?.queue?.length || 0 };
    }

    const currentQueue = current?.queue || [];
    if (currentQueue.length >= VALIDATION_LIMITS.MAX_MUSIC_QUEUE) {
      throw new Error(
        `قائمة انتظار البوت ممتلئة (الحد الأقصى ${VALIDATION_LIMITS.MAX_MUSIC_QUEUE} مقطعًا).`
      );
    }

    const newItem: MusicQueueItem = {
      id: generateSafeId('trk', 10),
      url: params.media.url,
      title: params.media.title,
      sourceType: params.media.sourceType,
      ...(params.media.youtubeVideoId
        ? { youtubeVideoId: params.media.youtubeVideoId }
        : {}),
      requestedBy: params.user.uid,
      requestedByName: requesterName,
    };

    const nextQueue = [...currentQueue, newItem];
    await setDoc(musicRef, {
      id: 'state',
      serverId: params.serverId,
      trackUrl: current!.trackUrl,
      trackTitle: current!.trackTitle,
      sourceType: current!.sourceType,
      ...(current?.youtubeVideoId ? { youtubeVideoId: current.youtubeVideoId } : {}),
      isPlaying: current!.isPlaying,
      requestedBy: params.user.uid,
      requestedByName: requesterName,
      queue: nextQueue,
      updatedAt: serverTimestamp(),
    });
    return { status: 'queued', queueLength: nextQueue.length };
  } catch (error) {
    if (error instanceof Error && error.message.includes('ممتلئة')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleServerMusicPlayState(params: {
  serverId: string;
  user: User;
  profile?: UserProfile | null;
  isPlaying: boolean;
}): Promise<void> {
  const path = `servers/${params.serverId}/music/state`;
  const musicRef = doc(db, 'servers', params.serverId, 'music', 'state');
  const requesterName = safeDisplayName(params.user, params.profile);

  try {
    const snap = await getDoc(musicRef);
    if (!snap.exists()) {
      throw new Error('لا يوجد مقطع قيد التشغيل حاليًا.');
    }
    const current = snap.data() as ServerMusicState;
    if (current.sourceType === 'none' || !current.trackUrl) {
      throw new Error('لا يوجد مقطع قيد التشغيل حاليًا.');
    }

    await setDoc(musicRef, {
      id: 'state',
      serverId: params.serverId,
      trackUrl: current.trackUrl,
      trackTitle: current.trackTitle,
      sourceType: current.sourceType,
      ...(current.youtubeVideoId ? { youtubeVideoId: current.youtubeVideoId } : {}),
      isPlaying: params.isPlaying,
      requestedBy: params.user.uid,
      requestedByName: requesterName,
      queue: current.queue || [],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('لا يوجد مقطع')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function skipServerMusic(params: {
  serverId: string;
  user: User;
  profile?: UserProfile | null;
}): Promise<{ skippedTo: string | null }> {
  const path = `servers/${params.serverId}/music/state`;
  const musicRef = doc(db, 'servers', params.serverId, 'music', 'state');
  const requesterName = safeDisplayName(params.user, params.profile);

  try {
    const snap = await getDoc(musicRef);
    if (!snap.exists()) {
      return { skippedTo: null };
    }
    const current = snap.data() as ServerMusicState;
    const queue = current.queue || [];

    if (queue.length > 0) {
      const [nextItem, ...rest] = queue;
      await setDoc(musicRef, {
        id: 'state',
        serverId: params.serverId,
        trackUrl: nextItem.url,
        trackTitle: nextItem.title,
        sourceType: nextItem.sourceType,
        ...(nextItem.youtubeVideoId ? { youtubeVideoId: nextItem.youtubeVideoId } : {}),
        isPlaying: true,
        requestedBy: params.user.uid,
        requestedByName: requesterName,
        queue: rest,
        updatedAt: serverTimestamp(),
      });
      return { skippedTo: nextItem.title };
    }

    await setDoc(musicRef, {
      id: 'state',
      serverId: params.serverId,
      trackUrl: '',
      trackTitle: '',
      sourceType: 'none',
      isPlaying: false,
      requestedBy: params.user.uid,
      requestedByName: requesterName,
      queue: [],
      updatedAt: serverTimestamp(),
    });
    return { skippedTo: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function stopServerMusic(params: {
  serverId: string;
  user: User;
  profile?: UserProfile | null;
}): Promise<void> {
  const path = `servers/${params.serverId}/music/state`;
  const musicRef = doc(db, 'servers', params.serverId, 'music', 'state');
  const requesterName = safeDisplayName(params.user, params.profile);

  try {
    await setDoc(musicRef, {
      id: 'state',
      serverId: params.serverId,
      trackUrl: '',
      trackTitle: '',
      sourceType: 'none',
      isPlaying: false,
      requestedBy: params.user.uid,
      requestedByName: requesterName,
      queue: [],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/* ---------------- Server Profile & VIP Role Management ---------------- */

export async function updateServerProfile(params: {
  serverId: string;
  uid: string;
  name: string;
  iconColor: string;
  coverImage: string;
}): Promise<void> {
  const cleanName = params.name.trim().slice(0, VALIDATION_LIMITS.SERVER_NAME_MAX_LEN);
  if (!cleanName) {
    throw new Error('اسم السيرفر مطلوب.');
  }
  const cleanColor = VALIDATION_LIMITS.HEX_COLOR_PATTERN.test(params.iconColor)
    ? params.iconColor
    : '#5865F2';
  const cleanCover = (params.coverImage || '').slice(0, VALIDATION_LIMITS.SERVER_COVER_MAX_LEN);
  const path = `servers/${params.serverId}`;

  const batch = writeBatch(db);
  batch.update(doc(db, 'servers', params.serverId), {
    name: cleanName,
    iconColor: cleanColor,
    coverImage: cleanCover,
  });
  batch.update(doc(db, 'users', params.uid, 'memberships', params.serverId), {
    serverName: cleanName,
    serverIconColor: cleanColor,
    coverImage: cleanCover,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setServerDisabled(params: {
  serverId: string;
  disabled: boolean;
}): Promise<void> {
  const path = `servers/${params.serverId}`;
  try {
    await updateDoc(doc(db, 'servers', params.serverId), {
      disabled: params.disabled,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resetServerState(params: {
  serverId: string;
  uid: string;
  serverName: string;
  user: User;
  profile?: UserProfile | null;
}): Promise<void> {
  const path = `servers/${params.serverId}`;
  const defaultColor = '#5865F2';
  const newInvite = generateInviteCode(10);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'invites', newInvite), {
      code: newInvite,
      serverId: params.serverId,
      serverName: params.serverName.slice(0, VALIDATION_LIMITS.SERVER_NAME_MAX_LEN),
      serverIconColor: defaultColor,
      createdBy: params.uid,
      active: true,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'servers', params.serverId), {
      iconColor: defaultColor,
      coverImage: '',
      defaultInviteCode: newInvite,
    });
    batch.update(doc(db, 'users', params.uid, 'memberships', params.serverId), {
      serverIconColor: defaultColor,
      coverImage: '',
    });
    await batch.commit();
    await stopServerMusic({ serverId: params.serverId, user: params.user, profile: params.profile }).catch(
      () => {}
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setMemberRole(params: {
  serverId: string;
  targetUid: string;
  role: 'vip' | 'member';
}): Promise<void> {
  const path = `servers/${params.serverId}/members/${params.targetUid}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'servers', params.serverId, 'members', params.targetUid), {
    role: params.role,
    ...(params.role === 'vip'
      ? {
          vipPermissions: {
            banMembers: true,
            kickMembers: true,
            moderateVoice: true,
            deleteMessages: true,
            manageChannels: true,
            manageServer: true,
            manageSounds: true,
          },
        }
      : {}),
  });
  batch.update(doc(db, 'users', params.targetUid, 'memberships', params.serverId), {
    role: params.role,
  });

  try {
    await batch.commit();
    // Sync privilegedUids across server channels so hidden/private channels reflect new VIPs immediately
    try {
      const [membersSnap, channelsSnap] = await Promise.all([
        getDocs(collection(db, 'servers', params.serverId, 'members')),
        getDocs(collection(db, 'servers', params.serverId, 'channels')),
      ]);
      const privilegedUids = membersSnap.docs
        .map((d) => d.data() as { uid: string; role: MemberRole })
        .filter((m) => m.role === 'owner' || m.role === 'vip')
        .map((m) => m.uid)
        .slice(0, 50);
      if (privilegedUids.length > 0 && !channelsSnap.empty) {
        const chBatch = writeBatch(db);
        channelsSnap.docs.forEach((chDoc) => {
          chBatch.update(chDoc.ref, { privilegedUids });
        });
        await chBatch.commit();
      }
    } catch {
      // Ignore secondary sync error
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateVipPermissions(params: {
  serverId: string;
  targetUid: string;
  permissions: {
    banMembers: boolean;
    kickMembers: boolean;
    moderateVoice: boolean;
    deleteMessages: boolean;
    manageChannels: boolean;
    manageServer: boolean;
    manageSounds: boolean;
  };
}): Promise<void> {
  const path = `servers/${params.serverId}/members/${params.targetUid}`;
  try {
    await updateDoc(doc(db, 'servers', params.serverId, 'members', params.targetUid), {
      vipPermissions: {
        banMembers: Boolean(params.permissions.banMembers),
        kickMembers: Boolean(params.permissions.kickMembers),
        moderateVoice: Boolean(params.permissions.moderateVoice),
        deleteMessages: Boolean(params.permissions.deleteMessages),
        manageChannels: Boolean(params.permissions.manageChannels),
        manageServer: Boolean(params.permissions.manageServer),
        manageSounds: Boolean(params.permissions.manageSounds),
      },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/* ---------------- Private 1-on-1 Calls & Mini-Community ---------------- */

export async function startPrivateCall(params: {
  user: User;
  profile?: UserProfile | null;
  target: {
    uid: string;
    displayName: string;
    photoURL?: string;
  };
}): Promise<string> {
  if (params.target.uid === params.user.uid) {
    throw new Error('لا يمكنك الاتصال بنفسك.');
  }

  const blockSnap = await getDoc(doc(db, 'users', params.user.uid, 'blocks', params.target.uid));
  if (blockSnap.exists()) {
    throw new Error('هذا الشخص محظور لديك. قم بإلغاء الحظر أولًا.');
  }

  const callId = generateSafeId('pcall', 14);
  const notifId = generateSafeId('ntf', 14);
  const callerName = safeDisplayName(params.user, params.profile);
  const callerPhoto = safePhotoURL(params.user, params.profile);
  const path = `privateCalls/${callId}`;

  const batch = writeBatch(db);
  batch.set(doc(db, 'privateCalls', callId), {
    id: callId,
    creatorId: params.user.uid,
    title: 'مكالمة خاصة',
    isMiniCommunity: false,
    status: 'active',
    invitedUids: [params.user.uid, params.target.uid],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', params.target.uid, 'notifications', notifId), {
    id: notifId,
    recipientId: params.target.uid,
    type: 'call_invite',
    title: 'مكالمة خاصة واردة',
    body: `يتصل بك ${callerName} الآن في مكالمة خاصة (1 ضد 1)`.slice(0, 240),
    fromUid: params.user.uid,
    fromName: callerName,
    fromPhotoURL: callerPhoto,
    callId,
    read: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return callId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addParticipantToPrivateCall(params: {
  call: PrivateCall;
  user: User;
  profile?: UserProfile | null;
  target: {
    uid: string;
    displayName: string;
  };
}): Promise<{ upgradedToMiniCommunity: boolean; totalInvited: number }> {
  const { call, user, profile, target } = params;
  if (target.uid === user.uid) {
    throw new Error('لا يمكنك إضافة نفسك إلى المكالمة.');
  }
  if (call.status !== 'active') {
    throw new Error('انتهت هذه المكالمة بالفعل.');
  }

  const blockSnap = await getDoc(doc(db, 'users', user.uid, 'blocks', target.uid));
  if (blockSnap.exists()) {
    throw new Error('هذا الشخص محظور لديك. قم بإلغاء الحظر أولًا.');
  }

  const callerName = safeDisplayName(user, profile);
  const callerPhoto = safePhotoURL(user, profile);
  const notifId = generateSafeId('ntf', 14);
  const path = `privateCalls/${call.id}`;

  if (call.invitedUids.includes(target.uid)) {
    // Re-ping participant cleanly without duplicating in invitedUids
    try {
      await setDoc(doc(db, 'users', target.uid, 'notifications', notifId), {
        id: notifId,
        recipientId: target.uid,
        type: 'call_invite',
        title: call.isMiniCommunity ? 'دعوة إلى مجتمع صغير' : 'تذكير بمكالمة خاصة',
        body: `يدعوك ${callerName} للانضمام إلى ${call.isMiniCommunity ? call.title || 'مجتمع صغير' : 'المكالمة الخاصة'}`.slice(
          0,
          240
        ),
        fromUid: user.uid,
        fromName: callerName,
        fromPhotoURL: callerPhoto,
        callId: call.id,
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${target.uid}/notifications/${notifId}`);
    }
    return {
      upgradedToMiniCommunity: call.isMiniCommunity,
      totalInvited: call.invitedUids.length,
    };
  }

  if (call.invitedUids.length >= VALIDATION_LIMITS.MAX_PRIVATE_CALL_PARTICIPANTS) {
    throw new Error(
      `الحد الأقصى للمكالمة الجماعية المصغّرة هو ${VALIDATION_LIMITS.MAX_PRIVATE_CALL_PARTICIPANTS} أشخاص.`
    );
  }

  const nextInvited = [...call.invitedUids, target.uid];
  const nextIsMiniCommunity = nextInvited.length >= 3 || call.isMiniCommunity;
  const nextTitle =
    nextIsMiniCommunity && (!call.title || call.title === 'مكالمة خاصة')
      ? 'مجتمع صغير'
      : call.title || 'مجتمع صغير';

  const batch = writeBatch(db);
  batch.update(doc(db, 'privateCalls', call.id), {
    invitedUids: nextInvited,
    isMiniCommunity: nextIsMiniCommunity,
    title: nextTitle.slice(0, VALIDATION_LIMITS.PRIVATE_CALL_TITLE_MAX_LEN),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', target.uid, 'notifications', notifId), {
    id: notifId,
    recipientId: target.uid,
    type: 'call_invite',
    title: nextIsMiniCommunity ? 'دعوة إلى مجتمع صغير' : 'دعوة إلى مكالمة خاصة',
    body: `أضافك ${callerName} إلى ${nextIsMiniCommunity ? 'مجتمع صغير (مكالمة جماعية)' : 'مكالمة خاصة'}`.slice(
      0,
      240
    ),
    fromUid: user.uid,
    fromName: callerName,
    fromPhotoURL: callerPhoto,
    callId: call.id,
    read: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      upgradedToMiniCommunity: nextIsMiniCommunity && !call.isMiniCommunity,
      totalInvited: nextInvited.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePrivateCallTitle(params: {
  callId: string;
  title: string;
}): Promise<void> {
  const cleanTitle = params.title.trim().slice(0, VALIDATION_LIMITS.PRIVATE_CALL_TITLE_MAX_LEN);
  if (!cleanTitle) {
    throw new Error('اسم المجتمع الصغير مطلوب.');
  }
  const path = `privateCalls/${params.callId}`;
  try {
    await updateDoc(doc(db, 'privateCalls', params.callId), {
      title: cleanTitle,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function endPrivateCall(params: { callId: string }): Promise<void> {
  const path = `privateCalls/${params.callId}`;
  try {
    await updateDoc(doc(db, 'privateCalls', params.callId), {
      status: 'ended',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    if (code === 'permission-denied' || code === 'not-found') {
      // Already ended/declined/missed (terminal state locked by rules)
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function declinePrivateCall(params: {
  call: PrivateCall;
  uid: string;
}): Promise<void> {
  const { call, uid } = params;
  const path = `privateCalls/${call.id}`;
  const nextDeclined = Array.from(new Set([...(call.declinedUids || []), uid])).slice(
    0,
    VALIDATION_LIMITS.MAX_PRIVATE_CALL_PARTICIPANTS
  );
  const nonCreatorInvited = call.invitedUids.filter((id) => id !== call.creatorId);
  const shouldMarkCallDeclined =
    (!call.isMiniCommunity && call.invitedUids.length <= 2) ||
    (nonCreatorInvited.length > 0 &&
      nonCreatorInvited.every((id) => nextDeclined.includes(id)));

  try {
    await updateDoc(doc(db, 'privateCalls', call.id), {
      declinedUids: nextDeclined,
      ...(shouldMarkCallDeclined ? { status: 'declined' } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    if (code !== 'permission-denied' && code !== 'not-found') {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  try {
    await deleteDoc(doc(db, 'privateCalls', call.id, 'participants', uid));
  } catch {
    // Ignore if user never joined participants subcollection
  }
}

export async function markPrivateCallMissed(params: { callId: string }): Promise<void> {
  try {
    await updateDoc(doc(db, 'privateCalls', params.callId), {
      status: 'missed',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore if call is already terminal (ended/declined/missed) or deleted
  }
}

export async function refreshPrivateCallHeartbeat(params: { callId: string }): Promise<void> {
  try {
    await updateDoc(doc(db, 'privateCalls', params.callId), {
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking heartbeat; ignore if call ended
  }
}

export async function markCallNotificationsAsMissedOrDeclined(params: {
  uid: string;
  notifications: UserNotification[];
  mode: 'missed' | 'declined';
}): Promise<void> {
  const { uid, notifications, mode } = params;
  if (notifications.length === 0) return;

  const batch = writeBatch(db);
  for (const n of notifications.slice(0, 50)) {
    const ref = doc(db, 'users', uid, 'notifications', n.id);
    if (mode === 'declined') {
      batch.update(ref, {
        type: 'missed_call',
        title: 'مكالمة مرفوضة',
        body: `تم إلغاء المكالمة من ${n.fromName}`.slice(0, 240),
        read: true,
      });
    } else {
      batch.update(ref, {
        type: 'missed_call',
        title: 'مكالمة فائتة',
        body: `فاتتك مكالمة من ${n.fromName}`.slice(0, 240),
        read: n.read,
      });
    }
  }
  try {
    await batch.commit();
  } catch {
    // Best effort transition so offline calls show in log cleanly
  }
}

/* ---------------- Presence, Audio Settings, Blocked Servers, Channel Privacy & FCM ---------------- */

export async function setUserPresence(params: {
  uid: string;
  online: boolean;
  activeServerId?: string;
  addMinutes?: number;
}): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      uid: params.uid,
      online: params.online,
      activeServerId: params.activeServerId || '',
      lastSeenAt: serverTimestamp(),
    };
    if (params.addMinutes && params.addMinutes > 0) {
      payload.activeMinutes = increment(Math.floor(params.addMinutes));
    }
    await setDoc(doc(db, 'presence', params.uid), payload, { merge: true });
  } catch {
    // Non-blocking heartbeat
  }
}

export async function setServerActivePresence(params: {
  serverId: string;
  uid: string;
  inVoice: boolean;
}): Promise<void> {
  try {
    await setDoc(doc(db, 'servers', params.serverId, 'activePresence', params.uid), {
      uid: params.uid,
      inVoice: params.inVoice,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking presence
  }
}

export async function clearServerActivePresence(params: {
  serverId: string;
  uid: string;
}): Promise<void> {
  try {
    await deleteDoc(doc(db, 'servers', params.serverId, 'activePresence', params.uid));
  } catch {
    // Ignore
  }
}

export async function saveAudioSettings(params: {
  uid: string;
  settings: AudioSettings;
}): Promise<void> {
  const path = `users/${params.uid}/settings/audio`;
  try {
    await setDoc(doc(db, 'users', params.uid, 'settings', 'audio'), {
      noiseSuppression: Boolean(params.settings.noiseSuppression),
      micDeviceId: (params.settings.micDeviceId || '').slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function blockServer(params: {
  uid: string;
  server: {
    serverId: string;
    serverName: string;
    serverIconColor: string;
    coverImage?: string;
  };
}): Promise<void> {
  const path = `users/${params.uid}/blockedServers/${params.server.serverId}`;
  try {
    await setDoc(doc(db, 'users', params.uid, 'blockedServers', params.server.serverId), {
      serverId: params.server.serverId,
      serverName: params.server.serverName.trim().slice(0, VALIDATION_LIMITS.SERVER_NAME_MAX_LEN) || 'سيرفر',
      serverIconColor: VALIDATION_LIMITS.HEX_COLOR_PATTERN.test(params.server.serverIconColor)
        ? params.server.serverIconColor
        : '#5865F2',
      ...(params.server.coverImage
        ? { coverImage: params.server.coverImage.slice(0, VALIDATION_LIMITS.SERVER_COVER_MAX_LEN) }
        : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function unblockServer(params: {
  uid: string;
  serverId: string;
}): Promise<void> {
  const path = `users/${params.uid}/blockedServers/${params.serverId}`;
  try {
    await deleteDoc(doc(db, 'users', params.uid, 'blockedServers', params.serverId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateChannelPrivacy(params: {
  serverId: string;
  channelId: string;
  name: string;
  description: string;
  visibility: ChannelVisibility;
  allowedUids: string[];
  privilegedUids: string[];
}): Promise<void> {
  const path = `servers/${params.serverId}/channels/${params.channelId}`;
  const cleanName = params.name
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, VALIDATION_LIMITS.CHANNEL_NAME_MAX_LEN);
  if (!cleanName) {
    throw new Error('اسم القناة مطلوب.');
  }
  const cleanDesc = params.description.trim().slice(0, VALIDATION_LIMITS.CHANNEL_DESC_MAX_LEN);
  try {
    await updateDoc(doc(db, 'servers', params.serverId, 'channels', params.channelId), {
      name: cleanName,
      description: cleanDesc,
      visibility: params.visibility,
      allowedUids: Array.from(new Set(params.allowedUids)).slice(0, 50),
      privilegedUids: Array.from(new Set(params.privilegedUids)).slice(0, 50),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function requestChannelAccess(params: {
  serverId: string;
  serverName: string;
  serverIconColor: string;
  channelId: string;
  channelName: string;
  user: User;
  profile?: UserProfile | null;
  privilegedUids: string[];
}): Promise<void> {
  const requestId = `${params.channelId}__${params.user.uid}`;
  const reqRef = doc(db, 'servers', params.serverId, 'channelAccessRequests', requestId);
  const path = `servers/${params.serverId}/channelAccessRequests/${requestId}`;
  const requesterName = safeDisplayName(params.user, params.profile);
  const requesterPhotoURL = safePhotoURL(params.user, params.profile);

  const existingSnap = await getDoc(reqRef);
  if (existingSnap.exists()) {
    const existing = existingSnap.data() as ChannelAccessRequest;
    if (existing.status === 'pending') {
      throw new Error('تم إرسال طلب الدخول مسبقًا، بانتظار موافقة المالك أو VIP.');
    }
    // Remove old approved/rejected doc before creating fresh pending request
    await deleteDoc(reqRef).catch(() => {});
  }

  const batch = writeBatch(db);
  batch.set(reqRef, {
    id: requestId,
    serverId: params.serverId,
    channelId: params.channelId,
    channelName: params.channelName.slice(0, VALIDATION_LIMITS.CHANNEL_NAME_MAX_LEN),
    requesterUid: params.user.uid,
    requesterName,
    requesterPhotoURL,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const targets = Array.from(new Set(params.privilegedUids)).filter(
    (uid) => uid !== params.user.uid
  );
  targets.forEach((recipientUid) => {
    const notifId = generateSafeId('ntf', 14);
    batch.set(doc(db, 'users', recipientUid, 'notifications', notifId), {
      id: notifId,
      recipientId: recipientUid,
      type: 'channel_access_request',
      title: `طلب دخول إلى #${params.channelName}`.slice(0, 120),
      body: `يطلب ${requesterName} الدخول إلى القناة الخاصة "${params.channelName}" في ${params.serverName}`.slice(
        0,
        240
      ),
      fromUid: params.user.uid,
      fromName: requesterName,
      fromPhotoURL: requesterPhotoURL,
      serverId: params.serverId,
      serverName: params.serverName.slice(0, VALIDATION_LIMITS.SERVER_NAME_MAX_LEN),
      serverIconColor: params.serverIconColor,
      channelId: params.channelId,
      channelName: params.channelName.slice(0, VALIDATION_LIMITS.CHANNEL_NAME_MAX_LEN),
      requestId,
      read: false,
      createdAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondChannelAccessRequest(params: {
  serverId: string;
  serverName: string;
  serverIconColor: string;
  request: ChannelAccessRequest;
  approve: boolean;
  reviewer: User;
  reviewerProfile?: UserProfile | null;
}): Promise<void> {
  const path = `servers/${params.serverId}/channelAccessRequests/${params.request.id}`;
  const reviewerName = safeDisplayName(params.reviewer, params.reviewerProfile);
  const reviewerPhoto = safePhotoURL(params.reviewer, params.reviewerProfile);

  const batch = writeBatch(db);
  batch.update(doc(db, 'servers', params.serverId, 'channelAccessRequests', params.request.id), {
    status: params.approve ? 'approved' : 'rejected',
    reviewedBy: params.reviewer.uid,
    updatedAt: serverTimestamp(),
  });

  if (params.approve) {
    batch.update(doc(db, 'servers', params.serverId, 'channels', params.request.channelId), {
      allowedUids: arrayUnion(params.request.requesterUid),
    });

    const notifId = generateSafeId('ntf', 14);
    batch.set(doc(db, 'users', params.request.requesterUid, 'notifications', notifId), {
      id: notifId,
      recipientId: params.request.requesterUid,
      type: 'channel_access_approved',
      title: `تمت الموافقة على دخولك إلى #${params.request.channelName}`.slice(0, 120),
      body: `وافق ${reviewerName} على طلب دخولك إلى "${params.request.channelName}" في ${params.serverName}`.slice(
        0,
        240
      ),
      fromUid: params.reviewer.uid,
      fromName: reviewerName,
      fromPhotoURL: reviewerPhoto,
      serverId: params.serverId,
      serverName: params.serverName.slice(0, VALIDATION_LIMITS.SERVER_NAME_MAX_LEN),
      serverIconColor: params.serverIconColor,
      channelId: params.request.channelId,
      channelName: params.request.channelName.slice(0, VALIDATION_LIMITS.CHANNEL_NAME_MAX_LEN),
      read: false,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveFcmToken(params: {
  uid: string;
  token: string;
}): Promise<void> {
  const cleanToken = params.token.trim();
  if (!cleanToken) return;
  // Deterministic safe doc ID derived from token suffix/hash
  const tokenId = `tok_${cleanToken.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}`;
  const path = `users/${params.uid}/fcmTokens/${tokenId}`;
  try {
    await setDoc(doc(db, 'users', params.uid, 'fcmTokens', tokenId), {
      token: cleanToken.slice(0, 1024),
      uid: params.uid,
      platform: (navigator.platform || 'web').slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
