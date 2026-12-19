import { useLayoutEffect, useState } from 'react';
import { ChevronDown, Moon, Sun, SunMoon } from 'lucide-react';
import type { Lang } from '../../lib/store';
import './theme.css';

const key = 'hustly-theme';

function preference(value: string | null) {
  return value === 'light' || value === 'dark' ? value : 'auto';
}

type Mode = 'auto' | 'light' | 'dark';

function savedMode(): Mode | null {
  if (typeof window === 'undefined') return null;
  try {
    return preference(localStorage.getItem(key));
  } catch {
    // Reading may be blocked. Keep the current choice if there is one.
    return null;
  }
}

interface Props {
  lang: Lang;
  temporary: boolean;
  onTemporaryChange: (temporary: boolean) => void;
}

export default function ThemePicker({
  lang,
  temporary,
  onTemporaryChange,
}: Props) {
  const [mode, setMode] = useState<Mode>(() => savedMode() ?? 'auto');
  const vi = lang === 'vi';
  const labels = vi
    ? { auto: 'Tự động', light: 'Sáng', dark: 'Tối' }
    : { auto: 'Auto', light: 'Light', dark: 'Dark' };
  const Icon = { auto: SunMoon, light: Sun, dark: Moon }[mode];

  useLayoutEffect(() => {
    const root = document.documentElement;
    let timer: number;

    function apply() {
      window.clearTimeout(timer);
      if (mode !== 'auto') {
        root.dataset.theme = mode;
        return;
      }
      // Match the pre-paint script in index.html and follow local clock changes.
      const now = new Date();
      const hour = now.getHours();
      const theme = hour >= 6 && hour < 18 ? 'light' : 'dark';
      if (root.dataset.theme !== theme) root.dataset.theme = theme;
      if (!document.hidden)
        timer = window.setTimeout(apply, 60_000 - (now.getTime() % 60_000));
    }

    function refresh() {
      // Notifications can be stale. Queue the latest value even when it
      // matches this render, since another update may still be pending.
      const latest = temporary ? mode : (savedMode() ?? mode);
      setMode(latest);
      if (latest === 'auto' && mode === 'auto') apply();
    }
    function onStorage(event: StorageEvent) {
      if (event.key === key || event.key === null) refresh();
    }

    apply();
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [mode, temporary]);

  return (
    <label className="theme-picker" title={vi ? 'Giao diện' : 'Theme'}>
      <Icon size={17} aria-hidden="true" />
      <span aria-hidden="true">{labels[mode]}</span>
      <ChevronDown size={13} aria-hidden="true" />
      <select
        aria-label={vi ? 'Giao diện' : 'Theme'}
        aria-describedby={temporary ? 'theme-warning' : undefined}
        value={mode}
        onChange={(event) => {
          const next = preference(event.currentTarget.value);
          setMode(next);
          try {
            if (next === 'auto') localStorage.removeItem(key);
            else localStorage.setItem(key, next);
            onTemporaryChange(false);
          } catch {
            onTemporaryChange(true);
          }
        }}
      >
        <option value="auto">
          {labels.auto} · {labels.light} 06:00–18:00
        </option>
        <option value="light">{labels.light}</option>
        <option value="dark">{labels.dark}</option>
      </select>
    </label>
  );
}
