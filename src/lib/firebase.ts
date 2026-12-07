import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const BOOTSTRAP_ADMIN_EMAIL = 'busbank0lemichae1@gmail.com';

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

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

// Blueprint field length bounds (synchronized with firebase-blueprint.json & firestore.rules)
const FIELD_LIMITS = {
  name: 120,
  email: 200,
  phone: 40,
  service: 100,
  businessType: 200,
  day: 50,
  time: 50,
} as const;

export type ConsultationSource = 'chatbot' | 'contact-form';
export type ConsultationStatus = 'new' | 'contacted';
export type StaffRole = 'owner' | 'staff';

export interface ConsultationInput {
  name: string;
  email: string;
  phone: string;
  service: string;
  businessType: string;
  day: string;
  time: string;
  source: ConsultationSource;
}

export interface ConsultationRecord extends ConsultationInput {
  id: string;
  status: ConsultationStatus;
  createdAtLabel: string;
  createdAtMs: number;
}

export interface StaffMemberRecord {
  uid: string;
  email: string;
  role: StaffRole;
}

export interface StaffAccessResult {
  authorized: boolean;
  role: StaffRole | null;
}

function sanitizeBoundedString(
  value: string,
  maxLength: number,
  fallback = 'Not specified'
): string {
  const cleaned = value.trim().replace(/\s+/g, ' ');
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLength);
}

function formatTimestamp(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }
  return 'Just now';
}

export async function createConsultationRecord(
  input: ConsultationInput
): Promise<string> {
  const id = `consult_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `consultations/${id}`;

  const payload = {
    name: sanitizeBoundedString(input.name, FIELD_LIMITS.name),
    email: sanitizeBoundedString(input.email, FIELD_LIMITS.email),
    phone: sanitizeBoundedString(input.phone, FIELD_LIMITS.phone),
    service: sanitizeBoundedString(input.service, FIELD_LIMITS.service),
    businessType: sanitizeBoundedString(
      input.businessType,
      FIELD_LIMITS.businessType
    ),
    day: sanitizeBoundedString(input.day, FIELD_LIMITS.day),
    time: sanitizeBoundedString(input.time, FIELD_LIMITS.time),
    source: input.source === 'contact-form' ? 'contact-form' : 'chatbot',
    status: 'new' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'consultations', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function checkStaffAccess(
  user: User | null
): Promise<StaffAccessResult> {
  if (!user || !user.emailVerified) {
    return { authorized: false, role: null };
  }
  if (user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    return { authorized: true, role: 'owner' };
  }

  const adminPath = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    if (!snap.exists()) {
      return { authorized: false, role: null };
    }
    const role = snap.data()?.role;
    if (role === 'owner' || role === 'staff') {
      return { authorized: true, role };
    }
    return { authorized: false, role: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, adminPath);
  }
}

export function subscribeConsultations(
  onData: (records: ConsultationRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const collectionPath = 'consultations';
  const q = query(
    collection(db, collectionPath),
    orderBy('createdAt', 'desc'),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ConsultationRecord[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const createdAtMs =
          data.createdAt instanceof Timestamp
            ? data.createdAt.toMillis()
            : Date.now();
        return {
          id: docSnap.id,
          name: String(data.name || 'Not specified'),
          email: String(data.email || 'Not specified'),
          phone: String(data.phone || 'Not specified'),
          service: String(data.service || 'Not specified'),
          businessType: String(data.businessType || 'Not specified'),
          day: String(data.day || 'Not specified'),
          time: String(data.time || 'Not specified'),
          source:
            data.source === 'contact-form' ? 'contact-form' : 'chatbot',
          status: data.status === 'contacted' ? 'contacted' : 'new',
          createdAtLabel: formatTimestamp(data.createdAt),
          createdAtMs,
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeStaffMembers(
  onData: (members: StaffMemberRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const collectionPath = 'admins';
  const q = query(collection(db, collectionPath), limit(50));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: StaffMemberRecord[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          uid: docSnap.id,
          email: String(data.email || ''),
          role: data.role === 'owner' ? 'owner' : 'staff',
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function setStaffMemberRole(
  uid: string,
  email: string,
  role: StaffRole
): Promise<void> {
  const cleanUid = uid.trim();
  const cleanEmail = email.trim().toLowerCase().slice(0, 200);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
    throw new Error('Invalid Firebase User ID format.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }

  const docRef = doc(db, 'admins', cleanUid);
  const docPath = `admins/${cleanUid}`;
  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, {
        email: cleanEmail,
        role,
      });
    } else {
      await setDoc(docRef, {
        email: cleanEmail,
        role,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function removeStaffMember(uid: string): Promise<void> {
  const docPath = `admins/${uid}`;
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function updateConsultationStatus(
  id: string,
  status: ConsultationStatus
): Promise<void> {
  const docPath = `consultations/${id}`;
  try {
    await updateDoc(doc(db, 'consultations', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteConsultationRecord(id: string): Promise<void> {
  const docPath = `consultations/${id}`;
  try {
    await deleteDoc(doc(db, 'consultations', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function signInAdminWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}
