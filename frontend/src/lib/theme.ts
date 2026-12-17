export type StudioThemeId = 'orange' | 'white' | 'red' | 'dark' | 'ocean' | 'emerald';

export interface StudioThemeOption {
  id: StudioThemeId;
  name: string;
  subtitle: string;
  bgPreview: string;
  surfacePreview: string;
  accentPreview: string;
  isDark?: boolean;
}

export const STUDIO_THEMES: StudioThemeOption[] = [
  {
    id: 'orange',
    name: 'Warm Orange',
    subtitle: 'Default studio sandstone',
    bgPreview: '#f6ede3',
    surfacePreview: '#ffffff',
    accentPreview: '#e25303',
  },
  {
    id: 'white',
    name: 'Pure White',
    subtitle: 'Clean Apple light',
    bgPreview: '#f5f5f7',
    surfacePreview: '#ffffff',
    accentPreview: '#007aff',
  },
  {
    id: 'red',
    name: 'Crimson Red',
    subtitle: 'Vibrant ruby shader',
    bgPreview: '#fdf2f2',
    surfacePreview: '#ffffff',
    accentPreview: '#EC2128',
  },
  {
    id: 'dark',
    name: 'Midnight Dark',
    subtitle: 'iOS true dark mode',
    bgPreview: '#0c0c0f',
    surfacePreview: '#18181d',
    accentPreview: '#ff7a1a',
    isDark: true,
  },
  {
    id: 'ocean',
    name: 'Ocean Blue',
    subtitle: 'Cool indigo glass',
    bgPreview: '#eef4fb',
    surfacePreview: '#ffffff',
    accentPreview: '#2563eb',
  },
  {
    id: 'emerald',
    name: 'Emerald Mint',
    subtitle: 'Fresh sage calm',
    bgPreview: '#eef7f2',
    surfacePreview: '#ffffff',
    accentPreview: '#059669',
  },
];

const THEME_KEY = 'ims_studio_theme';

export function getStudioTheme(): StudioThemeId {
  if (typeof window === 'undefined') return 'orange';
  const saved = localStorage.getItem(THEME_KEY) as StudioThemeId | null;
  if (saved && STUDIO_THEMES.some((t) => t.id === saved)) return saved;
  return 'orange';
}

export function applyStudioTheme(id: StudioThemeId) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (id === 'orange') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', id);
  }
  const meta = STUDIO_THEMES.find((t) => t.id === id);
  const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeMeta && meta) {
    themeMeta.content = meta.bgPreview;
  }
}

export function setStudioTheme(id: StudioThemeId) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(THEME_KEY, id);
  }
  applyStudioTheme(id);
}
