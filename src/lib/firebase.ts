import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function toReadableArabicError(
  error: unknown,
  fallback = 'حدث خطأ غير متوقع، يرجى المحاولة مرة أخرى.'
): string {
  if (!error) return fallback;
  let raw = error instanceof Error ? error.message : String(error);
  const trimmed = raw.trim();

  // Unwrap structured FirestoreErrorInfo JSON thrown by handleFirestoreError
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Partial<FirestoreErrorInfo>;
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        raw = parsed.error.trim();
      }
    } catch {
      // Keep original string if JSON parsing fails
    }
  }

  const lower = raw.toLowerCase();
  if (
    lower.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions')
  ) {
    return 'تعذّر إتمام الطلب بسبب صلاحيات الحساب أو قيود الأمان. تأكد من تسجيل الدخول بحساب مفعّل وأعد المحاولة.';
  }
  if (
    lower.includes('unavailable') ||
    lower.includes('client is offline') ||
    lower.includes('failed to get document') ||
    lower.includes('network-request-failed')
  ) {
    return 'تعذّر الاتصال بالخادم. تحقق من اتصالك بالإنترنت وحاول مجددًا.';
  }
  if (lower.includes('not-found')) {
    return 'لم يتم العثور على الحساب أو الطلب المطلوب.';
  }
  if (lower.includes('already-exists')) {
    return 'هذا الطلب أو السجل موجود بالفعل.';
  }
  if (lower.includes('resource-exhausted')) {
    return 'تم إرسال عدد كبير من الطلبات. انتظر لحظة وحاول مرة أخرى.';
  }
  if (lower.includes('deadline-exceeded')) {
    return 'انتهت مهلة الاتصال بالخادم. حاول مرة أخرى.';
  }

  // Return friendly Arabic/custom messages as-is; hide raw Firebase/JSON internals
  if (
    !trimmed.startsWith('{') &&
    !lower.includes('firebase') &&
    !lower.includes('firestore') &&
    raw.trim().length > 0
  ) {
    return raw.trim();
  }
  return fallback;
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();
