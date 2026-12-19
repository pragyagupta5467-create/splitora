import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { setAccessToken, setUnauthorizedHandler } from '../services/api';
import {
  fetchCurrentUser,
  loginWithCredentials,
  logoutSession,
  registerCandidate,
  updateUserPreferences,
  updateUserProfile,
} from '../services/authService';
import { useTheme } from './ThemeContext';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const { setTheme } = useTheme();

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAccessToken(null);
      setUser(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        // Calls /auth/me; if short-lived access token expired, Axios interceptor
        // automatically exchanges the HttpOnly refresh cookie at /auth/refresh.
        const verifiedUser = await fetchCurrentUser();
        if (active) {
          setUser(verifiedUser);
          if (verifiedUser?.preferences?.theme) {
            setTheme(verifiedUser.preferences.theme);
          }
        }
      } catch (err) {
        if (active && err?.status === 401) {
          setAccessToken(null);
          setUser(null);
        }
      } finally {
        if (active) {
          setInitializing(false);
        }
      }
    }

    restoreSession();

    return () => {
      active = false;
    };
  }, [setTheme]);

  const applyAuthenticatedUser = useCallback(
    (authUser) => {
      setUser(authUser);
      if (authUser?.preferences?.theme) {
        setTheme(authUser.preferences.theme);
      }
      return authUser;
    },
    [setTheme]
  );

  const login = useCallback(
    async (email, password, remember = true) => {
      const data = await loginWithCredentials(email, password, remember);
      return applyAuthenticatedUser(data.user);
    },
    [applyAuthenticatedUser]
  );

  const register = useCallback(
    async ({ name, email, password, inviteToken }) => {
      const data = await registerCandidate({ name, email, password, inviteToken });
      const loggedUser = applyAuthenticatedUser(data.user);
      return { user: loggedUser, acceptedGroup: data.acceptedGroup || null };
    },
    [applyAuthenticatedUser]
  );

  const savePreferences = useCallback(
    async (prefs) => {
      const updatedUser = await updateUserPreferences(prefs);
      setUser(updatedUser);
      if (updatedUser?.preferences?.theme) {
        setTheme(updatedUser.preferences.theme);
      }
      return updatedUser;
    },
    [setTheme]
  );

  const saveProfile = useCallback(async (profile) => {
    const updatedUser = await updateUserProfile(profile);
    setUser(updatedUser);
    return updatedUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutSession();
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      initializing,
      login,
      register,
      logout,
      savePreferences,
      saveProfile,
    }),
    [user, initializing, login, register, logout, savePreferences, saveProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
