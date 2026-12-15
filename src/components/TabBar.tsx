import { FamilyIcon, HomeIcon, ListIcon, RecipeIcon } from './Icons';
import type { Route } from '../App';

export function TabBar({ route }: { route: Route }) {
  const tab = (r: Route, label: string, icon: JSX.Element) => (
    <a className="tab" href={'#/' + (r === 'home' ? '' : r)} aria-current={route === r ? 'page' : undefined}>{icon}{label}</a>
  );
  return (
    <nav className="tabbar" aria-label="주요 메뉴">
      {tab('home', '홈', <HomeIcon />)}
      {tab('timeline', '타임라인', <ListIcon />)}
      {tab('recipes', '레시피', <RecipeIcon />)}
      {tab('family', '가족', <FamilyIcon />)}
    </nav>
  );
}
