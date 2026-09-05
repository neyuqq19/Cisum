import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getAuth, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signInAnonymously, 
  signOut as fbSignOut, 
  onAuthStateChanged 
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  doc, 
  setDoc, 
  deleteDoc, 
  onSnapshot,
  writeBatch
} from 'firebase/firestore';

const STORAGE_KEY = 'cisum_firebase_config';

// Cấu hình Firebase mặc định cho Cisum
export const DEFAULT_FIREBASE_CONFIG = {
  apiKey: "AIzaSyB63-9WCBlX5XowXq6AwyeIfmghb9QSn8s",
  authDomain: "cisum-5707d.firebaseapp.com",
  projectId: "cisum-5707d",
  storageBucket: "cisum-5707d.firebasestorage.app",
  messagingSenderId: "661447082751",
  appId: "1:661447082751:web:3da7787870b826985482ca",
  measurementId: "G-MCXYSJ4HS1"
};

// Lấy config từ cấu hình mặc định, localStorage hoặc biến môi trường .env
export function getFirebaseConfig() {
  // 1. Ưu tiên cấu hình mặc định đã gắn sẵn
  if (DEFAULT_FIREBASE_CONFIG && DEFAULT_FIREBASE_CONFIG.apiKey) {
    return DEFAULT_FIREBASE_CONFIG;
  }

  // 2. Kiểm tra localStorage (nếu có ghi đè)
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && (parsed.apiKey || parsed.projectId)) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Lỗi đọc firebase config từ localStorage:', e);
  }

  // 3. Kiểm tra Vite env vars
  if (import.meta.env.VITE_FIREBASE_API_KEY && import.meta.env.VITE_FIREBASE_PROJECT_ID) {
    return {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID
    };
  }

  return null;
}

export function saveFirebaseConfig(configObj) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(configObj));
  window.location.reload();
}

export function clearFirebaseConfig() {
  localStorage.removeItem(STORAGE_KEY);
  window.location.reload();
}

export function isFirebaseConfigured() {
  return getFirebaseConfig() !== null;
}

// Khởi tạo instance
let appInstance = null;
let authInstance = null;
let dbInstance = null;

export function initFirebase() {
  if (appInstance) {
    return { app: appInstance, auth: authInstance, db: dbInstance };
  }

  const config = getFirebaseConfig();
  if (!config) return null;

  try {
    if (getApps().length === 0) {
      appInstance = initializeApp(config);
    } else {
      appInstance = getApp();
    }
    authInstance = getAuth(appInstance);
    dbInstance = getFirestore(appInstance);
    return { app: appInstance, auth: authInstance, db: dbInstance };
  } catch (err) {
    console.error('Lỗi khởi tạo Firebase:', err);
    return null;
  }
}

// Các hàm Auth trợ giúp
export async function loginWithGoogle() {
  const instances = initFirebase();
  if (!instances?.auth) throw new Error('Firebase chưa được cấu hình');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(instances.auth, provider);
}

export async function loginAnonymously() {
  const instances = initFirebase();
  if (!instances?.auth) throw new Error('Firebase chưa được cấu hình');
  return signInAnonymously(instances.auth);
}

export async function logoutUser() {
  const instances = initFirebase();
  if (!instances?.auth) return;
  return fbSignOut(instances.auth);
}

export function subscribeAuthState(callback) {
  const instances = initFirebase();
  if (!instances?.auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(instances.auth, callback);
}

// Các hàm Cloud Firestore trợ giúp
export function subscribeUserPlaylists(uid, callback) {
  const instances = initFirebase();
  if (!instances?.db || !uid) return () => {};
  const colRef = collection(instances.db, 'users', uid, 'playlists');
  return onSnapshot(colRef, (snapshot) => {
    const list = [];
    snapshot.forEach((d) => list.push(d.data()));
    callback(list);
  }, (err) => {
    console.error('Firestore playlist snapshot error:', err);
  });
}

export function subscribeUserTracks(uid, callback) {
  const instances = initFirebase();
  if (!instances?.db || !uid) return () => {};
  const colRef = collection(instances.db, 'users', uid, 'tracks');
  return onSnapshot(colRef, (snapshot) => {
    const list = [];
    snapshot.forEach((d) => list.push(d.data()));
    callback(list);
  }, (err) => {
    console.error('Firestore tracks snapshot error:', err);
  });
}

export function cleanForFirestore(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(cleanForFirestore).filter(v => v !== undefined);
  const cleaned = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      cleaned[k] = cleanForFirestore(v);
    }
  }
  return cleaned;
}

export async function syncPlaylistToFirestore(uid, playlist) {
  const instances = initFirebase();
  if (!instances?.db || !uid || !playlist?.id) return;
  const docRef = doc(instances.db, 'users', uid, 'playlists', playlist.id);
  return setDoc(docRef, cleanForFirestore(playlist), { merge: true });
}

export async function deletePlaylistFromFirestore(uid, playlistId) {
  const instances = initFirebase();
  if (!instances?.db || !uid || !playlistId) return;
  const docRef = doc(instances.db, 'users', uid, 'playlists', playlistId);
  return deleteDoc(docRef);
}

export async function syncTrackToFirestore(uid, track) {
  const instances = initFirebase();
  if (!instances?.db || !uid || !track?.id) return;
  const docRef = doc(instances.db, 'users', uid, 'tracks', track.id);
  return setDoc(docRef, cleanForFirestore(track), { merge: true });
}

export async function uploadAllLocalToFirestore(uid, playlists, tracks, userInfo = {}) {
  const instances = initFirebase();
  if (!instances?.db || !uid) return;
  
  // 1. Tạo document users/{uid} để Firebase Console hiển thị ngay collection users
  const userDocRef = doc(instances.db, 'users', uid);
  await setDoc(userDocRef, {
    uid,
    displayName: userInfo.displayName || 'Cisum User',
    email: userInfo.email || '',
    photoURL: userInfo.photoURL || '',
    lastSyncAt: Date.now()
  }, { merge: true });

  // 2. Lưu playlists theo batch
  const batch = writeBatch(instances.db);
  for (const pl of playlists) {
    if (pl?.id) {
      const ref = doc(instances.db, 'users', uid, 'playlists', pl.id);
      batch.set(ref, cleanForFirestore(pl), { merge: true });
    }
  }
  for (const trk of tracks.slice(0, 450)) {
    if (trk?.id) {
      const ref = doc(instances.db, 'users', uid, 'tracks', trk.id);
      batch.set(ref, cleanForFirestore(trk), { merge: true });
    }
  }
  await batch.commit();
}
