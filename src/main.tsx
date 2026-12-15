import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { Store, setStore, JOIN_KEY } from './lib/store';
import { DemoBackend } from './lib/demoBackend';
import { SupabaseBackend } from './lib/supabaseBackend';
import '@fontsource/jua';
import './styles.css';

// 초대 링크(?join=CODE)는 로그인 뒤에도 쓰도록 저장하고 주소에서 지운다
const url = new URL(location.href);
const join = url.searchParams.get('join');
if (join) {
  localStorage.setItem(JOIN_KEY, join.toUpperCase());
  url.searchParams.delete('join');
  history.replaceState(null, '', url.pathname + url.search + url.hash);
}

const sbUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const sbKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const backend = sbUrl && sbKey ? new SupabaseBackend(sbUrl, sbKey) : new DemoBackend();
const store = new Store(backend);
setStore(store);
store.init();

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
