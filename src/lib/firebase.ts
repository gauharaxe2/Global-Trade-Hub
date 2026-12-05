import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, type User } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  type Unsubscribe
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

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

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map((provider) => ({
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

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

function clampString(val: string | null | undefined, maxLen: number): string {
  return (val || '').trim().slice(0, maxLen);
}

const VALID_ROLES = ['buyer', 'dropshipper', 'manufacturer', 'wholesaler'] as const;

export async function syncSignedInUserToFirestore(user: User, preferredRole?: string) {
  if (!user.emailVerified) return;
  const uid = user.uid;
  const profilePath = `userProfiles/${uid}`;
  const privatePath = `users/${uid}/private/info`;

  const role = VALID_ROLES.includes(preferredRole as any) ? (preferredRole as string) : 'buyer';
  const fullName = clampString(user.displayName || user.email?.split('@')[0] || 'Trade Member', 120) || 'Trade Member';
  const email = clampString(user.email || '', 254);

  try {
    const profileRef = doc(db, 'userProfiles', uid);
    const existingProfile = await getDoc(profileRef);
    if (!existingProfile.exists()) {
      await setDoc(profileRef, {
        uid,
        fullName,
        role,
        isVerified: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(profileRef, {
        fullName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }

  try {
    const privateRef = doc(db, 'users', uid, 'private', 'info');
    const existingPrivate = await getDoc(privateRef);
    if (!existingPrivate.exists()) {
      await setDoc(privateRef, {
        uid,
        email,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(privateRef, {
        email,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }
}

export async function signInWithGoogle(preferredRole?: string) {
  const provider = new GoogleAuthProvider();
  const credential = await signInWithPopup(auth, provider);
  await syncSignedInUserToFirestore(credential.user, preferredRole);
  const idToken = await credential.user.getIdToken();
  const refreshToken = credential.user.refreshToken;
  return { user: credential.user, idToken, refreshToken };
}

export async function signOutFirebase() {
  await signOut(auth);
}

export async function listUserCollection(subcollection: 'cartItems' | 'wishlistItems' | 'sourcedProducts' | 'storeConnections' | 'productListings') {
  const user = auth.currentUser;
  if (!user) return [];
  const path = `users/${user.uid}/${subcollection}`;
  try {
    const snap = await getDocs(collection(db, 'users', user.uid, subcollection));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeUserCollection(
  subcollection: 'cartItems' | 'wishlistItems' | 'sourcedProducts' | 'storeConnections' | 'productListings',
  onData: (items: any[]) => void
): Unsubscribe | null {
  const user = auth.currentUser;
  if (!user) return null;
  const path = `users/${user.uid}/${subcollection}`;
  return onSnapshot(
    collection(db, 'users', user.uid, subcollection),
    (snapshot) => {
      onData(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function upsertUserCartItem(productId: string, quantity: number) {
  const user = auth.currentUser;
  if (!user) return;
  const itemId = String(productId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `users/${user.uid}/cartItems/${itemId}`;
  try {
    const ref = doc(db, 'users', user.uid, 'cartItems', itemId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, { quantity: Math.max(1, Math.floor(quantity)) });
    } else {
      await setDoc(ref, {
        userId: user.uid,
        productId: itemId,
        quantity: Math.max(1, Math.floor(quantity)),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeUserCartItem(productId: string) {
  const user = auth.currentUser;
  if (!user) return;
  const itemId = String(productId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `users/${user.uid}/cartItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'cartItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchOpenRfqs() {
  const path = 'rfqs';
  try {
    const q = query(collection(db, 'rfqs'), where('status', '==', 'open'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// Run connection test on boot and expose browser bridge for static JS pages
if (typeof window !== 'undefined') {
  testConnection();
  onAuthStateChanged(auth, (user) => {
    (window as any).__GTH_FIREBASE_USER__ = user ? { uid: user.uid, email: user.email, emailVerified: user.emailVerified } : null;
  });
  (window as any).GTHFirebase = {
    app,
    db,
    auth,
    OperationType,
    handleFirestoreError,
    signInWithGoogle,
    signOutFirebase,
    listUserCollection,
    subscribeUserCollection,
    upsertUserCartItem,
    removeUserCartItem,
    fetchOpenRfqs,
  };
}
