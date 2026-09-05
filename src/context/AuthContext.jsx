import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  initFirebase, 
  subscribeAuthState, 
  loginWithGoogle as fbLoginGoogle, 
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
    return () => unsub();
  }, []);

  const loginWithGoogle = async () => {
    return fbLoginGoogle();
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
