import { createContext, useContext, useEffect, useState } from 'react';
import apiClient, {
  clearStoredTokens,
  extractApiError,
  getStoredTokens,
  setStoredTokens,
} from '../services/apiClient';
import { INITIAL_USER } from '../data/mockData';

const AUTH_STORAGE_KEY = 'recruitai_auth_user';
const DEMO_MODE_KEY = 'recruitai_demo_mode';

const AuthContext = createContext(null);

function normalizeUser(raw) {
  if (!raw) return null;
  return {
    id: raw.id,
    fullName: raw.full_name || raw.fullName || 'Recruiter',
    email: raw.email,
    role: raw.role || 'recruiter',
    jobTitle: raw.job_title || raw.jobTitle || raw.role || 'Talent Acquisition Lead',
    organization: raw.organization_name || raw.organization || 'Workspace',
    organizationId: raw.organization_id || raw.organizationId || null,
    avatarInitials: raw.avatar_initials || raw.avatarInitials || 'RA',
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(AUTH_STORAGE_KEY);
      return saved ? normalizeUser(JSON.parse(saved)) : null;
    } catch {
      return null;
    }
  });

  const [isDemoMode, setIsDemoMode] = useState(() => {
    try {
      return localStorage.getItem(DEMO_MODE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const { access } = getStoredTokens();
    if (access && !isDemoMode) {
      apiClient
        .get('/auth/profile/')
        .then((res) => {
          const normalized = normalizeUser(res.data);
          setUser(normalized);
          try {
            localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(normalized));
          } catch {
            // Ignore
          }
        })
        .catch(() => {
          // Keep current state or clear on token expiry
        });
    }
  }, [isDemoMode]);

  const persistSession = (rawUser, access, refresh, demo = false) => {
    const normalized = normalizeUser(rawUser);
    if (access) setStoredTokens(access, refresh);
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(normalized));
      localStorage.setItem(DEMO_MODE_KEY, demo ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
    setIsDemoMode(demo);
    setUser(normalized);
    return normalized;
  };

  const login = async ({ email, password }) => {
    if (!email?.trim() || !password?.trim()) {
      throw new Error('Please enter both your work email and password.');
    }

    try {
      const res = await apiClient.post('/auth/login/', {
        email: email.trim(),
        password,
      });
      return persistSession(res.data.user, res.data.access, res.data.refresh, false);
    } catch (err) {
      // Only fall back to explicit synthetic demo if backend is unreachable
      if (!err.response && email.trim().toLowerCase() === INITIAL_USER.email) {
        return persistSession(INITIAL_USER, null, null, true);
      }
      throw new Error(extractApiError(err, 'Invalid credentials or backend unreachable.'));
    }
  };

  const enterDemoMode = () => {
    clearStoredTokens();
    return persistSession(
      { ...INITIAL_USER, organization: 'Acme Demo Talent (Synthetic)' },
      null,
      null,
      true
    );
  };

  const register = async ({ fullName, email, organization, role, password }) => {
    if (!fullName?.trim() || !email?.trim() || !organization?.trim() || !password) {
      throw new Error('All required fields must be completed.');
    }
    try {
      const res = await apiClient.post('/auth/register/', {
        full_name: fullName.trim(),
        email: email.trim(),
        organization_name: organization.trim(),
        role: role === 'Hiring Manager' ? 'hiring_manager' : 'admin',
        job_title: role || 'Talent Acquisition Lead',
        password,
      });
      return persistSession(res.data.user, res.data.access, res.data.refresh, false);
    } catch (err) {
      throw new Error(extractApiError(err, 'Registration failed.'));
    }
  };

  const updateProfile = async (updates) => {
    if (isDemoMode) {
      const updated = { ...user, ...updates };
      try {
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore
      }
      setUser(updated);
      return updated;
    }
    const res = await apiClient.patch('/auth/profile/', {
      full_name: updates.fullName,
      job_title: updates.jobTitle,
    });
    const normalized = normalizeUser(res.data);
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore
    }
    setUser(normalized);
    return normalized;
  };

  const logout = async () => {
    const { refresh } = getStoredTokens();
    if (refresh && !isDemoMode) {
      try {
        await apiClient.post('/auth/logout/', { refresh });
      } catch {
        // Best-effort server logout
      }
    }
    clearStoredTokens();
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      localStorage.removeItem(DEMO_MODE_KEY);
    } catch {
      // Ignore
    }
    setIsDemoMode(false);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isDemoMode,
        login,
        enterDemoMode,
        register,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside an AuthProvider');
  return ctx;
}
