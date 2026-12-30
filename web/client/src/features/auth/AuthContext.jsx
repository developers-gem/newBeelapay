import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { storage } from '../../api/storage.js';
import { setAccessToken, setUnauthorizedHandler } from '../../api/client.js';
import {
  loginRequest,
  registerRequest,
  verifyOtpRequest,
  logoutRequest,
  fetchMe,
} from './auth.api.js';

const AuthContext = createContext(null);
const REFRESH_TOKEN_KEY = 'beelapay.refreshToken';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    storage.remove(REFRESH_TOKEN_KEY);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    setInitializing(false);
    // Foundations-phase scope: no silent session restore on page load yet
    // (that requires a refresh-token-only bootstrap flow) — every reload
    // starts logged out. Tracked as a follow-up, not a bug.
  }, [clearSession]);

  const applySession = useCallback((session) => {
    setAccessToken(session.accessToken);
    storage.set(REFRESH_TOKEN_KEY, session.refreshToken);
    setUser(session.profile);
  }, []);

  // Step 1 of registration: create the account and trigger an OTP send.
  // Returns { userId, phone, otpSent, devCode } — no session yet.
  const register = useCallback(async (payload) => {
    return registerRequest(payload);
  }, []);

  // Step 2: verifying the registration OTP activates the account and
  // establishes the session in one step (brief items 1-3).
  const verifyRegistrationOtp = useCallback(
    async ({ phone, code }) => {
      const session = await verifyOtpRequest({ phone, code, purpose: 'registration' });
      applySession(session);
      return session.profile;
    },
    [applySession],
  );

  const login = useCallback(
    async (credentials) => {
      const session = await loginRequest(credentials);
      applySession(session);
      return session.profile;
    },
    [applySession],
  );

  const refreshProfile = useCallback(async () => {
    const profile = await fetchMe();
    setUser(profile);
    return profile;
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = storage.get(REFRESH_TOKEN_KEY);
    try {
      if (refreshToken) await logoutRequest(refreshToken);
    } catch {
      // Best-effort server-side revocation — the local session is cleared
      // either way so the UI always reflects "logged out".
    }
    clearSession();
  }, [clearSession]);

  return (
    <AuthContext.Provider
      value={{ user, initializing, register, verifyRegistrationOtp, login, logout, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
