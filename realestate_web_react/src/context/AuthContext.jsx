import React, { createContext, useContext, useState, useCallback } from 'react';
import { getAuthSession, saveAuthSession, clearAuthSession } from '../api/apiClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getAuthSession());
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const login = useCallback((authPayload) => {
    saveAuthSession(authPayload);
    setUser(getAuthSession());
  }, []);

  const updateUserSession = useCallback((partial) => {
    if (partial.fullName) localStorage.setItem('re_user_name', partial.fullName);
    if (partial.companyName) localStorage.setItem('re_company_name', partial.companyName);
    setUser(getAuthSession());
  }, []);

  const logout = useCallback(() => {
    clearAuthSession();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, logout, updateUserSession, showToast }}>
      {children}
      {/* Global Toast Stack */}
      <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm">
        {toasts.map((t) => {
          const colors =
            t.type === 'success'
              ? 'bg-emerald-700 text-white border-emerald-800'
              : t.type === 'error'
              ? 'bg-red-700 text-white border-red-800'
              : 'bg-slate-900 text-white border-slate-700';
          return (
            <div key={t.id} className={`px-4 py-2.5 rounded-xl border shadow-lg text-xs font-semibold ${colors}`}>
              {t.message}
            </div>
          );
        })}
      </div>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
