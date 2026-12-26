import React, { createContext, useContext, useState, useEffect } from 'react';
import { App as CapApp } from '@capacitor/app';
import { isNativeIOS } from '../services/nativeAudio';
import { 
  initFirebase, 
  subscribeAuthState, 
  loginWithGoogle as fbLoginGoogle, 
  completeNativeGoogleAuth,
  loginAnonymously as fbLoginAnon, 
  logoutUser as fbLogout,
  isFirebaseConfigured,
  getFirebaseConfig,
  saveFirebaseConfig,
  clearFirebaseConfig
} from '../services/firebase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [isConfigured, setIsConfigured] = useState(isFirebaseConfigured());
  const [authLoading, setAuthLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    initFirebase();
    const unsub = subscribeAuthState((user) => {
      setCurrentUser(user);
      setAuthLoading(false);
    });

    let appUrlListener = null;
    if (isNativeIOS()) {
      CapApp.addListener('appUrlOpen', ({ url }) => {
        if (url && url.toLowerCase().startsWith('cisum://auth')) {
          completeNativeGoogleAuth(url)
            .then((user) => {
              if (user) setCurrentUser(user);
            })
            .catch((err) => {
              console.error('Native Google auth callback error:', err);
            });
        }
      }).then((listener) => {
        appUrlListener = listener;
      }).catch(() => {});
    }

    return () => {
      unsub();
      if (appUrlListener?.remove) {
        appUrlListener.remove();
      }
    };
  }, []);

  const loginWithGoogle = async () => {
    const res = await fbLoginGoogle();
    const user = res?.user || (res?.uid ? res : null);
    if (user) {
      setCurrentUser(user);
    }
    return res;
  };

  const loginAnonymously = async () => {
    return fbLoginAnon();
  };

  const logout = async () => {
    return fbLogout();
  };

  return (
    <AuthContext.Provider value={{
      currentUser,
      isConfigured,
      authLoading,
      isSyncing,
      setIsSyncing,
      loginWithGoogle,
      loginAnonymously,
      logout,
      getFirebaseConfig,
      saveFirebaseConfig,
      clearFirebaseConfig
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
