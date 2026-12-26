import { initializeApp, getApps, getApp } from 'firebase/app';
import { CisumNative, isNativeIOS } from './nativeAudio';
import { 
  getAuth, 
  initializeAuth,
  browserLocalPersistence,
  GoogleAuthProvider, 
  signInWithPopup, 
  signInWithCredential,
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
  appId: "1:661447082751:web:a7c7c4174e4411585482ca",
  measurementId: "G-QVXQXTNMH7"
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
    // Capacitor iOS WKWebView can hang on Firebase's default indexedDBLocalPersistence;
    // browserLocalPersistence (localStorage) is synchronous and reliable on iOS.
    if (isNativeIOS()) {
      try {
        authInstance = initializeAuth(appInstance, {
          persistence: browserLocalPersistence
        });
      } catch (e) {
        authInstance = getAuth(appInstance);
      }
    } else {
      authInstance = getAuth(appInstance);
    }
    dbInstance = getFirestore(appInstance);
    return { app: appInstance, auth: authInstance, db: dbInstance };
  } catch (err) {
    console.error('Lỗi khởi tạo Firebase:', err);
    return null;
  }
}

// Hàm lưu session Firebase User vào IndexedDB & LocalStorage cho Electron Desktop
export async function saveUserSessionToPersistence(apiKey, appName, userJson) {
  const key = `firebase:authUser:${apiKey}:${appName || '[DEFAULT]'}`;

  // 1. Lưu vào localStorage để hỗ trợ fallback
  try {
    localStorage.setItem(key, JSON.stringify(userJson));
  } catch (e) {
    console.warn('Lỗi lưu user vào localStorage:', e);
  }

  // 2. Lưu vào IndexedDB (Database chuẩn của Firebase Web SDK: firebaseLocalStorageDb)
  try {
    await new Promise((resolve, reject) => {
      const req = indexedDB.open('firebaseLocalStorageDb', 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('firebaseLocalStorage')) {
          db.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' });
        }
      };
      req.onsuccess = (e) => {
        const db = e.target.result;
        try {
          const tx = db.transaction(['firebaseLocalStorage'], 'readwrite');
          const store = tx.objectStore('firebaseLocalStorage');
          store.put({
            fbase_key: key,
            value: userJson
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = (txErr) => {
            db.close();
            reject(txErr);
          };
        } catch (txEx) {
          db.close();
          reject(txEx);
        }
      };
      req.onerror = (err) => reject(err);
    });
  } catch (e) {
    console.warn('Lỗi lưu user vào IndexedDB:', e);
  }
}

const IOS_AUTH_STATE_KEY = 'cisum_ios_oauth_state';

export async function completeNativeGoogleAuth(callbackUrl) {
  if (!callbackUrl || !callbackUrl.toLowerCase().startsWith('cisum://auth')) {
    throw new Error(`Callback URL không hợp lệ: ${String(callbackUrl || '').slice(0, 40)}`);
  }

  const instances = initFirebase();
  if (!instances?.auth) throw new Error('Firebase chưa được cấu hình');

  const queryIndex = callbackUrl.indexOf('?');
  const params = new URLSearchParams(queryIndex >= 0 ? callbackUrl.slice(queryIndex + 1) : '');
  const returnedState = params.get('state') || '';
  const expectedState = localStorage.getItem(IOS_AUTH_STATE_KEY) || '';
  localStorage.removeItem(IOS_AUTH_STATE_KEY);

  if (expectedState && returnedState !== expectedState) {
    throw new Error('Phiên xác thực không hợp lệ. Vui lòng thử đăng nhập lại.');
  }

  const googleIdToken = params.get('idToken');
  if (!googleIdToken) {
    throw new Error('Không nhận được mã đăng nhập Google (idToken).');
  }

  const credential = GoogleAuthProvider.credential(googleIdToken);
  const userCred = await signInWithCredential(instances.auth, credential);
  return userCred?.user || instances.auth.currentUser || null;
}

export async function loginWithGoogle() {
  const instances = initFirebase();
  if (!instances?.auth) throw new Error('Firebase chưa được cấu hình');

  // 1. Nếu đang chạy trong Electron Desktop: Mở trình duyệt hệ thống xác thực an toàn
  // Tránh triệt để các lỗi: disallowed_useragent, popup-closed-by-user, invalid-credential
  if (typeof window !== 'undefined' && window.electronAPI?.startGoogleAuth) {
    const authData = await window.electronAPI.startGoogleAuth();
    if (!authData || !authData.userJson) {
      throw new Error('Không nhận được dữ liệu xác thực từ trình duyệt');
    }

    const apiKey = authData.apiKey || DEFAULT_FIREBASE_CONFIG.apiKey;
    const appName = authData.appName || instances.auth.name || '[DEFAULT]';

    // Lưu session vào IndexedDB và localStorage của Electron
    await saveUserSessionToPersistence(apiKey, appName, authData.userJson);

    // Tải lại để Firebase Auth lập tức nhận diện session và kích hoạt onAuthStateChanged
    window.location.reload();
    return;
  }

  // 2. Nếu chạy trong app iOS (Capacitor): dùng ASWebAuthenticationSession gốc của Apple
  // (tự đóng cửa sổ và trả callback cisum://auth?state=...&idToken=... về app)
  if (isNativeIOS()) {
    const state =
      (typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : String(Date.now()) + Math.random().toString(36).slice(2));
    localStorage.setItem(IOS_AUTH_STATE_KEY, state);

    const authUrl = `https://cisum-music.vercel.app/auth-login.html?platform=ios&state=${encodeURIComponent(state)}`;
    const result = await CisumNative.startWebAuth({
      url: authUrl,
      callbackScheme: 'cisum'
    });
    if (!result?.url) {
      throw new Error('Không nhận được phản hồi đăng nhập từ Google.');
    }
    return completeNativeGoogleAuth(result.url);
  }

  // 3. Nếu chạy trên Web thông thường: Dùng signInWithPopup chuẩn
  const provider = new GoogleAuthProvider();
  provider.addScope('openid');
  provider.addScope('email');
  provider.addScope('profile');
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
