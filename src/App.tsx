import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useStore, getStore } from './lib/store';
import { isNightMode } from './lib/format';
import { Toast, type ToastData } from './components/Toast';
import { TabBar } from './components/TabBar';
import { Start } from './screens/Start';
import { Setup } from './screens/Setup';
import { Home } from './screens/Home';
import { Timeline } from './screens/Timeline';
import { Family } from './screens/Family';

export type Route = 'home' | 'timeline' | 'family';

const NIGHT_KEY = 'hk-night-auto';
export const nightAuto = () => localStorage.getItem(NIGHT_KEY) !== 'off';

type ShowToast = (t: Omit<ToastData, 'id'>) => void;
const ToastCtx = createContext<ShowToast>(() => {});
export const useToast = () => useContext(ToastCtx);

const ThemeCtx = createContext<{ night: boolean; auto: boolean; setAuto: (v: boolean) => void }>({ night: false, auto: true, setAuto: () => {} });
export const useTheme = () => useContext(ThemeCtx);

function parseHash(): { route: Route; arg: string } {
  const [, r = '', arg = ''] = location.hash.split('/');
  return { route: r === 'timeline' || r === 'family' ? r : 'home', arg };
}

let toastSeq = 0;

export function App() {
  const phase = useStore((s) => s.phase);
  const notice = useStore((s) => s.notice);
  const [hash, setHash] = useState(parseHash);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [auto, setAutoState] = useState(nightAuto);
  const [onboarding, setOnboarding] = useState(false);

  useEffect(() => {
    const on = () => setHash(parseHash());
    window.addEventListener('hashchange', on);
    const t = window.setInterval(() => setNow(new Date()), 60000);
    return () => { window.removeEventListener('hashchange', on); window.clearInterval(t); };
  }, []);

  const night = auto && isNightMode(now);
  useEffect(() => {
    document.documentElement.dataset.theme = night ? 'night' : 'day';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', night ? '#0F0F0E' : '#F6F4EF');
  }, [night]);

  const show = useCallback<ShowToast>((t) => setToast({ ...t, id: ++toastSeq }), []);
  const done = useCallback(() => setToast(null), []);
  useEffect(() => { if (notice) show({ text: notice.text }); }, [notice, show]);

  const setAuto = (v: boolean) => { localStorage.setItem(NIGHT_KEY, v ? 'on' : 'off'); setAutoState(v); };

  if (phase === 'noFamily' && !onboarding) setOnboarding(true);

  let body: JSX.Element;
  if (phase === 'loading') body = <div className="page" aria-busy="true" />;
  else if (phase === 'signedOut') body = <Start />;
  else if (onboarding) body = <Setup onDone={async () => { await getStore().loadFamily(); setOnboarding(false); location.hash = ''; }} />;
  else if (phase === 'noFamily') body = <div className="page" />;
  else {
    body = (
      <>
        {hash.route === 'home' && <Home />}
        {hash.route === 'timeline' && <Timeline />}
        {hash.route === 'family' && <Family arg={hash.arg} />}
        <TabBar route={hash.route} />
      </>
    );
  }

  return (
    <ThemeCtx.Provider value={{ night, auto, setAuto }}>
      <ToastCtx.Provider value={show}>
        <div className="app">
          {body}
          {toast && <Toast key={toast.id} t={toast} onDone={done} />}
        </div>
      </ToastCtx.Provider>
    </ThemeCtx.Provider>
  );
}
