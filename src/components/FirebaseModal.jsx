import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import { X, Cloud, RefreshCw, LogIn, LogOut, Check, AlertCircle, Settings, ShieldCheck, Sparkles } from 'lucide-react';

export default function FirebaseModal({ isOpen, onClose }) {
  const { 
    currentUser, 
    isConfigured, 
    isSyncing, 
    loginWithGoogle, 
    loginAnonymously, 
    logout, 
    getFirebaseConfig,
    saveFirebaseConfig, 
    clearFirebaseConfig 
  } = useAuth();

  const { uploadLocalDataToCloud } = useLibrary();

  const [activeTab, setActiveTab] = useState('account'); // 'account' | 'config'
  const [configText, setConfigText] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  if (!isOpen) return null;

  // Xử lý dán config Firebase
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

      // Trường hợp 1: Dạng JSON {"apiKey": "...", ...}
      if (text.startsWith('{') && text.endsWith('}')) {
        configObj = JSON.parse(text);
      } else {
        // Trường hợp 2: Dạng const firebaseConfig = { apiKey: "...", ... };
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          // Parse loose JS object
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
      setSuccessMessage('Đã lưu cấu hình thành công! Đang tải lại...');
    } catch (err) {
      setErrorMessage('Mã cấu hình không hợp lệ. Vui lòng kiểm tra lại mã copy từ Firebase Console.');
    }
  };

  const handleGoogleLogin = async () => {
    try {
      setErrorMessage('');
      await loginWithGoogle();
    } catch (err) {
      console.error(err);
      setErrorMessage(err.message || 'Lỗi đăng nhập Google. Hãy kiểm tra popup hoặc quyền truy cập.');
    }
  };

  const handleManualSync = async () => {
    setIsUploading(true);
    setSuccessMessage('');
    try {
      await uploadLocalDataToCloud();
      setSuccessMessage('Đã đồng bộ toàn bộ bài hát và playlist lên Firebase Cloud thành công!');
    } catch (err) {
      setErrorMessage('Lỗi đồng bộ: ' + err.message);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="apple-modal-overlay" onClick={onClose}>
      <div className="apple-modal-card firebase-modal-card" onClick={e => e.stopPropagation()}>
        {/* Header Modal */}
        <div className="apple-modal-header">
          <div className="firebase-header-title">
            <div className="firebase-badge-icon">
              <Cloud size={20} className="cloud-icon" />
            </div>
            <div>
              <h3>Đồng bộ Đám mây (Firebase)</h3>
              <p className="apple-modal-subtitle">Đồng bộ nhạc theo thời gian thực giữa iPhone, iPad và Máy tính</p>
            </div>
          </div>
          <button className="apple-modal-close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Tabs */}
        <div className="firebase-tabs">
          <button 
            className={`firebase-tab-btn ${activeTab === 'account' ? 'active' : ''}`}
            onClick={() => setActiveTab('account')}
          >
            <ShieldCheck size={16} />
            <span>Tài khoản & Đồng bộ</span>
          </button>
          <button 
            className={`firebase-tab-btn ${activeTab === 'config' ? 'active' : ''}`}
            onClick={() => setActiveTab('config')}
          >
            <Settings size={16} />
            <span>Cài đặt kết nối</span>
          </button>
        </div>

        {/* Thông báo lỗi / thành công */}
        {errorMessage && (
          <div className="firebase-alert error">
            <AlertCircle size={16} />
            <span>{errorMessage}</span>
          </div>
        )}
        {successMessage && (
          <div className="firebase-alert success">
            <Check size={16} />
            <span>{successMessage}</span>
          </div>
        )}

        {/* TAB 1: TÀI KHOẢN & ĐỒNG BỘ */}
        {activeTab === 'account' && (
          <div className="firebase-tab-content">
            {!isConfigured ? (
              <div className="firebase-not-configured-box">
                <Sparkles size={36} className="sparkle-icon" />
                <h4>Chưa kết nối Firebase</h4>
                <p>
                  Để đồng bộ playlist giữa iPhone và Máy tính, bạn chỉ cần tạo 1 dự án Firebase miễn phí và dán mã cấu hình vào ứng dụng.
                </p>
                <button 
                  className="btn-apple-action"
                  onClick={() => setActiveTab('config')}
                >
                  Dán cấu hình Firebase ngay
                </button>
              </div>
            ) : currentUser ? (
              /* Đã đăng nhập */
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
                    <h4>{currentUser.displayName || (currentUser.isAnonymous ? 'Người dùng Ẩn danh' : 'Người dùng Cisum')}</h4>
                    <p>{currentUser.email || 'Đã liên kết thiết bị'}</p>
                    <div className="sync-status-indicator">
                      <span className="pulse-dot" />
                      <span>Đang đồng bộ thời gian thực (Cloud Firestore)</span>
                    </div>
                  </div>
                </div>

                <div className="firebase-sync-actions">
                  <button 
                    className="btn-sync-cloud"
                    onClick={handleManualSync}
                    disabled={isUploading || isSyncing}
                  >
                    <RefreshCw size={16} className={isUploading || isSyncing ? 'spinning' : ''} />
                    <span>{isUploading ? 'Đang tải lên...' : 'Đẩy toàn bộ playlist lên Cloud'}</span>
                  </button>

                  <button 
                    className="btn-logout"
                    onClick={logout}
                  >
                    <LogOut size={16} />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Chưa đăng nhập */
              <div className="firebase-login-prompt">
                <div className="login-hero-box">
                  <Cloud size={40} className="cloud-hero-icon" />
                  <h4>Đăng nhập để đồng bộ</h4>
                  <p>Mọi playlist bạn tạo và bài hát bạn thả tim sẽ tự động xuất hiện trên tất cả các thiết bị cùng lúc.</p>
                </div>

                <div className="login-buttons-wrap">
                  <button 
                    className="btn-google-login"
                    onClick={handleGoogleLogin}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                    </svg>
                    <span>Tiếp tục với tài khoản Google</span>
                  </button>

                  <button 
                    className="btn-anon-login"
                    onClick={loginAnonymously}
                  >
                    <LogIn size={18} />
                    <span>Dùng thử chế độ Ẩn danh (Không cần tài khoản)</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: CÀI ĐẶT KẾT NỐI FIREBASE */}
        {activeTab === 'config' && (
          <div className="firebase-tab-content">
            <div className="firebase-guide-box">
              <h5>📌 Hướng dẫn lấy mã kết nối Firebase (Miễn phí 100%):</h5>
              <ol>
                <li>Vào <a href="https://console.firebase.google.com" target="_blank" rel="noreferrer">console.firebase.google.com</a> ➔ Tạo một dự án mới.</li>
                <li>Vào mục <strong>Authentication</strong> ➔ Bật phương thức đăng nhập <strong>Google</strong> (hoặc <strong>Anonymous</strong>).</li>
                <li>Vào mục <strong>Firestore Database</strong> ➔ Bấm <strong>Create database</strong> (chọn chế độ <i>Test mode</i>).</li>
                <li>Vào <strong>Project Settings (Cài đặt dự án)</strong> ➔ Thêm ứng dụng Web ➔ Sao chép đoạn mã <code>const firebaseConfig = &#123; ... &#125;;</code> và dán vào ô bên dưới:</li>
              </ol>
            </div>

            <div className="firebase-input-wrap">
              <label>Dán mã cấu hình Firebase vào đây:</label>
              <textarea 
                rows={6}
                placeholder={`const firebaseConfig = {
  apiKey: "AIzaSy...",
  authDomain: "your-app.firebaseapp.com",
  projectId: "your-app",
  storageBucket: "your-app.appspot.com",
  messagingSenderId: "...",
  appId: "1:...:web:..."
};`}
                value={configText}
                onChange={e => setConfigText(e.target.value)}
                className="firebase-textarea"
              />
            </div>

            <div className="firebase-config-footer">
              <button 
                className="btn-apple-action"
                onClick={handleSaveConfig}
              >
                Lưu và Kết nối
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
  );
}
