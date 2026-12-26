import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import { X, Cloud, RefreshCw, LogIn, LogOut, Check, AlertCircle, Settings, ShieldCheck } from 'lucide-react';

export default function FirebaseModal({ isOpen, onClose }) {
  const {
    currentUser,
    isConfigured,
    isSyncing,
    loginWithGoogle,
    loginAnonymously,
    logout,
    saveFirebaseConfig,
    clearFirebaseConfig
  } = useAuth();

  const { uploadLocalDataToCloud } = useLibrary();

  const [activeTab, setActiveTab] = useState('account');
  const [configText, setConfigText] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  if (!isOpen) return null;

  const handleSaveConfig = () => {
    setErrorMessage('');
    setSuccessMessage('');

    if (!configText.trim()) {
      setErrorMessage('Vui lòng dán mã cấu hình Firebase.');
      return;
    }

    try {
      let configObj = null;
      const text = configText.trim();

      if (text.startsWith('{') && text.endsWith('}')) {
        configObj = JSON.parse(text);
      } else {
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          const cleanJson = match[0]
            .replace(/([a-zA-Z0-9_]+)\s*:/g, '"$1":')
            .replace(/'/g, '"')
            .replace(/,\s*}/g, '}');
          configObj = JSON.parse(cleanJson);
        }
      }

      if (!configObj || !configObj.apiKey || !configObj.projectId) {
        throw new Error('Không tìm thấy trường apiKey hoặc projectId hợp lệ.');
      }

      saveFirebaseConfig(configObj);
      setSuccessMessage('Đã lưu cấu hình. Đang tải lại ứng dụng.');
    } catch (err) {
      setErrorMessage('Mã cấu hình không hợp lệ. Vui lòng kiểm tra lại đoạn mã từ Firebase Console.');
    }
  };

  const handleGoogleLogin = async () => {
    try {
      setErrorMessage('');
      setSuccessMessage('');
      setIsLoggingIn(true);
      await loginWithGoogle();
    } catch (err) {
      console.error(err);
      setErrorMessage(err?.message || 'Lỗi đăng nhập Google. Vui lòng thử lại.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleManualSync = async () => {
    setIsUploading(true);
    setSuccessMessage('');
    try {
      await uploadLocalDataToCloud();
      setSuccessMessage('Đã đồng bộ thư viện lên Firebase Cloud.');
    } catch (err) {
      setErrorMessage('Lỗi đồng bộ: ' + err.message);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box firebase-modal-card" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Đồng bộ đám mây">
        <div className="modal-header">
          <div className="title-with-icon">
            <div className="modal-icon-box">
              <Cloud size={16} strokeWidth={1.5} />
            </div>
            <div>
              <h2>Đồng bộ đám mây</h2>
              <p className="modal-header-subtitle">Firebase Firestore · Máy tính và iOS</p>
            </div>
          </div>
          <button className="btn-close-modal" onClick={onClose} aria-label="Đóng">
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="modal-body">
          <div className="firebase-tabs">
            <button
              className={`firebase-tab-btn ${activeTab === 'account' ? 'active' : ''}`}
              onClick={() => setActiveTab('account')}
            >
              <ShieldCheck size={16} strokeWidth={1.5} />
              <span>Tài khoản</span>
            </button>
            <button
              className={`firebase-tab-btn ${activeTab === 'config' ? 'active' : ''}`}
              onClick={() => setActiveTab('config')}
            >
              <Settings size={16} strokeWidth={1.5} />
              <span>Kết nối</span>
            </button>
          </div>

          {errorMessage && (
            <div className="firebase-alert error">
              <AlertCircle size={16} strokeWidth={1.5} />
              <span>{errorMessage}</span>
            </div>
          )}
          {successMessage && (
            <div className="firebase-alert success">
              <Check size={16} strokeWidth={1.5} />
              <span>{successMessage}</span>
            </div>
          )}

          {activeTab === 'account' && (
            <div className="firebase-tab-content">
              {!isConfigured ? (
                <div className="firebase-not-configured-box">
                  <Cloud size={28} strokeWidth={1.5} className="firebase-not-configured-icon" />
                  <h4>Chưa kết nối Firebase</h4>
                  <p>
                    Tạo một dự án Firebase miễn phí và dán mã cấu hình để đồng bộ playlist giữa các thiết bị.
                  </p>
                  <button
                    className="btn-primary"
                    onClick={() => setActiveTab('config')}
                  >
                    Thiết lập kết nối
                  </button>
                </div>
              ) : currentUser ? (
                <div className="firebase-user-profile">
                  <div className="user-profile-card">
                    <div className="user-avatar-large">
                      {currentUser.photoURL ? (
                        <img src={currentUser.photoURL} alt={currentUser.displayName || 'Avatar'} />
                      ) : (
                        <span>{(currentUser.displayName || currentUser.email || 'U')[0].toUpperCase()}</span>
                      )}
                    </div>
                    <div className="user-info">
                      <h4>{currentUser.displayName || (currentUser.isAnonymous ? 'Người dùng ẩn danh' : 'Người dùng Cisum')}</h4>
                      <p>{currentUser.email || 'Đã liên kết thiết bị'}</p>
                      <div className="sync-status-indicator">
                        <span className="static-status-dot" />
                        <span>Đang đồng bộ thời gian thực</span>
                      </div>
                    </div>
                  </div>

                  <div className="firebase-sync-actions">
                    <button
                      className="btn-sync-cloud"
                      onClick={handleManualSync}
                      disabled={isUploading || isSyncing}
                    >
                      <RefreshCw size={16} strokeWidth={1.5} className={isUploading || isSyncing ? 'spinning' : ''} />
                      <span>{isUploading ? 'Đang tải lên' : 'Đồng bộ lên Cloud'}</span>
                    </button>

                    <button
                      className="btn-logout"
                      onClick={logout}
                    >
                      <LogOut size={16} strokeWidth={1.5} />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="firebase-login-prompt">
                  <div className="login-hero-box">
                    <Cloud size={28} strokeWidth={1.5} className="cloud-hero-icon" />
                    <h4>Đăng nhập để đồng bộ</h4>
                    <p>Playlist và bài hát yêu thích sẽ tự động cập nhật trên mọi thiết bị cùng tài khoản.</p>
                  </div>

                  <div className="login-buttons-wrap">
                    <button
                      className="btn-google-login"
                      onClick={handleGoogleLogin}
                      disabled={isLoggingIn}
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                      </svg>
                      <span>{isLoggingIn ? 'Đang xác thực...' : 'Tiếp tục với Google'}</span>
                    </button>

                    <button
                      className="btn-anon-login"
                      onClick={loginAnonymously}
                    >
                      <LogIn size={16} strokeWidth={1.5} />
                      <span>Dùng chế độ ẩn danh</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'config' && (
            <div className="firebase-tab-content">
              <div className="firebase-guide-box">
                <h5>Cách lấy cấu hình Firebase</h5>
                <ol>
                  <li>Mở <a href="https://console.firebase.google.com" target="_blank" rel="noreferrer">console.firebase.google.com</a> và tạo dự án mới</li>
                  <li>Vào <strong>Authentication</strong>, bật đăng nhập <strong>Google</strong> hoặc <strong>Anonymous</strong></li>
                  <li>Vào <strong>Firestore Database</strong>, tạo cơ sở dữ liệu ở chế độ Test mode</li>
                  <li>Vào <strong>Project Settings</strong>, thêm ứng dụng Web rồi sao chép <code>firebaseConfig</code> dán vào bên dưới</li>
                </ol>
              </div>

              <div className="firebase-input-wrap">
                <label>Mã cấu hình Firebase</label>
                <textarea
                  rows={6}
                  placeholder={`const firebaseConfig = {\n  apiKey: "AIzaSy...",\n  authDomain: "your-app.firebaseapp.com",\n  projectId: "your-app",\n  storageBucket: "your-app.appspot.com",\n  messagingSenderId: "...",\n  appId: "1:...:web:..."\n};`}
                  value={configText}
                  onChange={e => setConfigText(e.target.value)}
                  className="firebase-textarea"
                />
              </div>

              <div className="firebase-config-footer">
                <button
                  className="btn-primary"
                  onClick={handleSaveConfig}
                >
                  Lưu và kết nối
                </button>
                {isConfigured && (
                  <button
                    className="btn-delete-config"
                    onClick={clearFirebaseConfig}
                    title="Xóa cấu hình hiện tại"
                  >
                    Xóa cấu hình
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
