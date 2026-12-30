export const API_BASE = process.env.NEXT_PUBLIC_API_URL || '';

export type ModuleKey = 'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING';

export interface AuthUser {
  id: number;
  name: string;
  phone?: string | null;
  email?: string | null;
}

export interface AdminUser {
  id: number;
  name: string;
  username: string;
  lastLoginAt?: string | null;
  createdAt?: string;
}

export interface AdminSession {
  token: string;
  admin: AdminUser;
}

export const MODULE_CATALOG: Array<{
  key: ModuleKey;
  slug: string;
  label: string;
  durationLabel: string;
  summary: string;
}> = [
  {
    key: 'LISTENING',
    slug: 'listening',
    label: 'Listening',
    durationLabel: '30m + 2m review',
    summary: 'Audio track console with inline note completion, tables, and MCQ sheets.',
  },
  {
    key: 'READING',
    slug: 'reading',
    label: 'Reading',
    durationLabel: '60m',
    summary: 'Side-by-side passage view with TFNG, headings matching, and summary blanks.',
  },
  {
    key: 'WRITING',
    slug: 'writing',
    label: 'Writing',
    durationLabel: '60m · 2 tasks',
    summary: 'Split prompt and word-counted editor for Task 1 visuals and Task 2 essays.',
  },
  {
    key: 'SPEAKING',
    slug: 'speaking',
    label: 'Speaking',
    durationLabel: '11–14m · 3 parts',
    summary: 'Part 1–3 interview prompts, 1-minute prep cue card timer, mic capture, and AI rubric.',
  },
];

export function assetUrl(url?: string | null): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

export async function apiFetch<T = any>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}/api${path}`, {
    ...init,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || `API Error ${res.status}`);
  }
  return data as T;
}

export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return String(m).padStart(2, '0') + ':' + String(rem).padStart(2, '0');
}

const AUTH_KEY = 'ims_auth_user';
const NAME_KEY = 'ims_student_name';
const ADMIN_KEY = 'ims_admin_session';

export function getAuthUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.id && parsed.name) return parsed as AuthUser;
    return null;
  } catch {
    return null;
  }
}

export function setAuthUser(user: AuthUser) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(AUTH_KEY, JSON.stringify(user));
  localStorage.setItem(NAME_KEY, user.name);
}

export function clearAuthUser() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(AUTH_KEY);
  localStorage.removeItem(NAME_KEY);
}

export function getStudentName(): string {
  const user = getAuthUser();
  if (user?.name) return user.name;
  if (typeof window === 'undefined') return 'Guest';
  return localStorage.getItem(NAME_KEY) || 'Guest';
}

export function setStudentName(name: string) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(NAME_KEY, name.trim() || 'Guest');
  }
}

export function getAdminSession(): AdminSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ADMIN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.token && parsed?.admin?.id) return parsed as AdminSession;
    return null;
  } catch {
    return null;
  }
}

export function setAdminSession(session: AdminSession) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(ADMIN_KEY, JSON.stringify(session));
  }
}

export function clearAdminSession() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(ADMIN_KEY);
  }
}

export async function adminFetch<T = any>(path: string, init?: RequestInit): Promise<T> {
  const sess = getAdminSession();
  const headers = new Headers(init?.headers || {});
  if (sess?.token) headers.set('Authorization', `Bearer ${sess.token}`);
  const res = await fetch(`${API_BASE}/api${path}`, {
    ...init,
    headers,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) clearAdminSession();
    throw new Error(data?.message || `API Error ${res.status}`);
  }
  return data as T;
}

export function trackTraffic(eventType: string, path: string) {
  if (typeof window === 'undefined') return;
  const user = getAuthUser();
  fetch(`${API_BASE}/api/traffic`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      eventType,
      path,
      userId: user?.id,
      studentName: user?.name,
    }),
  }).catch(() => {});
}

export interface StudioPreferences {
  defaultReviewTime: boolean;
  autoSwitchListening: boolean;
  allowManualAnswerOverride: boolean;
}

const PREF_KEY = 'ims_studio_prefs';

export function getStudioPreferences(): StudioPreferences {
  if (typeof window === 'undefined') {
    return { defaultReviewTime: true, autoSwitchListening: true, allowManualAnswerOverride: false };
  }
  try {
    const parsed = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
    return {
      defaultReviewTime: parsed.defaultReviewTime !== false,
      autoSwitchListening: parsed.autoSwitchListening !== false,
      allowManualAnswerOverride: parsed.allowManualAnswerOverride === true,
    };
  } catch {
    return { defaultReviewTime: true, autoSwitchListening: true, allowManualAnswerOverride: false };
  }
}

export function setStudioPreferences(prefs: StudioPreferences) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
  }
}
