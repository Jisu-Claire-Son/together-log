import type { Kind } from '../lib/types';

const P = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

export function KindIcon({ kind, size = 24 }: { kind: Kind; size?: number }) {
  const p = { ...P, width: size, height: size };
  switch (kind) {
    case 'feed': return <svg {...p}><path d="M9 3h6M10 3v3L8 9v11a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V9l-2-3V3" /><path d="M8 13h8" /></svg>;
    case 'food': return <svg {...p}><path d="M4 11h16a8 8 0 0 1-16 0z" /><path d="M15 4l-3 4" /></svg>;
    case 'sleep': return <svg {...p}><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></svg>;
    case 'diaper': return <svg {...p}><path d="M3 6h18v4a9 9 0 0 1-18 0z" /><path d="M8 6v3M16 6v3" /></svg>;
    case 'med': return <svg {...p}><path d="M10.5 3.5a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7-7z" /><path d="M7 10l7 7" /></svg>;
    case 'temp': return <svg {...p}><path d="M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z" /></svg>;
  }
}

export const HomeIcon = () => <svg {...P} width={22} height={22}><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" /></svg>;
export const ListIcon = () => <svg {...P} width={22} height={22}><path d="M8 6h12M8 12h12M8 18h12" /><circle cx="4" cy="6" r="1" /><circle cx="4" cy="12" r="1" /><circle cx="4" cy="18" r="1" /></svg>;
export const FamilyIcon = () => <svg {...P} width={22} height={22}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><circle cx="17" cy="9" r="2.5" /><path d="M16 14.5a5 5 0 0 1 5.5 5" /></svg>;
export const ChevronLeft = () => <svg {...P}><path d="M15 6l-6 6 6 6" /></svg>;
export const ChevronRight = ({ size = 24 }: { size?: number }) => <svg {...P} width={size} height={size}><path d="M9 6l6 6-6 6" /></svg>;
export const PlusIcon = () => <svg {...P} width={20} height={20}><path d="M12 5v14M5 12h14" /></svg>;
export const LogoMark = () => (
  <svg {...P} width={26} height={26} strokeWidth={2}><circle cx="9" cy="9" r="3.5" /><circle cx="16" cy="11" r="2.5" /><path d="M3 20a6 6 0 0 1 12 0M14 20a4.5 4.5 0 0 1 7 -3.5" /></svg>
);
export const EditIcon = () => <svg {...P} width={20} height={20}><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></svg>;
export const TrashIcon = () => <svg {...P} width={20} height={20}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>;
