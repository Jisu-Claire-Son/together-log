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
import { Recipes } from './screens/Recipes';

export type Route = 'home' | 'timeline' | 'recipes' | 'family';
const TITLES: Record<Route, string> = { home: '홈', timeline: '타임라인', recipes: '레시피', family: '가족' };

const NIGHT_KEY = 'hk-night-auto';
export const nightAuto = () => localStorage.getItem(NIGHT_KEY) !== 'off';

type ShowToast = (t: Omit<ToastData, 'id'>) => void;
const ToastCtx = createContext<ShowToast>(() => {});
export const useToast = () => useContext(ToastCtx);

const ThemeCtx = createContext<{ night: boolean; auto: boolean; setAuto: (v: boolean) => void }>({ night: false, auto: true, setAuto: () => {} });
export const useTheme = () => useContext(ThemeCtx);

function parseHash(): { route: Route; arg: string } {
  const [, r = '', arg = ''] = location.hash.split('/');
  return { route: r === 'timeline' || r === 'family' || r === 'recipes' ? r : 'home', arg };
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
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', night ? '#0F0F0E' : '#FFF7F9');
  }, [night]);

  // 화면마다 제목을 바꿔 스크린 리더와 탭 목록에서 어느 화면인지 알 수 있게
  useEffect(() => {
    const t = phase === 'signedOut' ? '시작' : onboarding ? '가족 만들기' : TITLES[hash.route];
    document.title = `${t} · 함께 기록`;
    window.scrollTo(0, 0);
  }, [hash.route, phase, onboarding]);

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
        {hash.route === 'recipes' && <Recipes />}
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
