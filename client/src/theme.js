export const ADMIN_THEME_KEY = 'smartcampus_admin_theme_v1';
export const ADMIN_COLOR_MODE_KEY = 'smartcampus_admin_color_mode_v1';

export const DASHBOARD_THEMES = {
  graphite: {
    dot: '#18181B',
    canvas: 'bg-[radial-gradient(ellipse_at_top_left,_#d3d7c3_0%,_#eceee3_38%,_#f6f6f2_75%,_#edece4_100%)]',
    sidebar: 'bg-[#E7E9DE]/85',
    spot: 'rgba(24, 24, 27, 0.05)',
    activeTab: 'bg-[#F4F3EE]/90'
  },
  cobalt: {
    dot: '#2563EB',
    canvas: 'bg-[#F3F6FC]',
    sidebar: 'bg-[#E8EEF9]/85',
    spot: 'rgba(37, 99, 235, 0.07)',
    activeTab: 'bg-[#EFF6FF]'
  },
  tangerine: {
    dot: '#EA580C',
    canvas: 'bg-[#FAF6F2]',
    sidebar: 'bg-[#F5ECE4]/85',
    spot: 'rgba(234, 88, 12, 0.07)',
    activeTab: 'bg-[#FFF7ED]'
  },
  forest: {
    dot: '#14532D',
    canvas: 'bg-[#F2F6F3]',
    sidebar: 'bg-[#E6EFE8]/85',
    spot: 'rgba(22, 101, 52, 0.07)',
    activeTab: 'bg-[#F0FDF4]'
  },
  terracotta: {
    dot: '#B45309',
    canvas: 'bg-[#F8F3EF]',
    sidebar: 'bg-[#F2EAE2]/85',
    spot: 'rgba(180, 83, 9, 0.07)',
    activeTab: 'bg-[#FEF3C7]/60'
  }
};

export function getSavedAdminTheme() {
  try {
    const saved = localStorage.getItem(ADMIN_THEME_KEY);
    return saved && DASHBOARD_THEMES[saved] ? saved : 'cobalt';
  } catch {
    return 'cobalt';
  }
}

export function setSavedAdminTheme(id) {
  try {
    localStorage.setItem(ADMIN_THEME_KEY, id);
  } catch {
    // ignore
  }
}

export function getSavedColorMode() {
  try {
    const saved = localStorage.getItem(ADMIN_COLOR_MODE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function setSavedColorMode(mode) {
  const next = mode === 'dark' ? 'dark' : 'light';
  try {
    localStorage.setItem(ADMIN_COLOR_MODE_KEY, next);
  } catch {
    // ignore
  }
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', next === 'dark');
  }
  return next;
}
