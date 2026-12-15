// 이유식·유아식 재료 고르기. 기본 재료 + 가족이 추가한 재료, 직접 추가
import { useId, useState } from 'react';
import { getStore, useStore } from '../lib/store';
import { INGREDIENT_GROUPS, cleanIngredient } from '../lib/ingredients';
import { CheckIcon, PlusIcon } from './Icons';
import { josa } from '../lib/josa';

export function IngredientChip({ name, on, onToggle }: { name: string; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="chip ing" aria-pressed={on} onClick={onToggle}>
      {on && <CheckIcon />}{name}
    </button>
  );
}

/** value: 고른 재료. 가족 재료로 저장하려면 store가 필요하다 */
export function IngredientPicker({ value, onChange, title = '재료', compact = false }: {
  value: string[]; onChange: (v: string[]) => void; title?: string; compact?: boolean;
}) {
  const store = getStore();
  const family = useStore((s) => s.family);
  const custom = family?.ingredients ?? [];
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const id = useId();

  const toggle = (n: string) => onChange(value.includes(n) ? value.filter((x) => x !== n) : [...value, n]);
  const known = new Set([...INGREDIENT_GROUPS.flatMap((g) => g.items), ...custom]);
  const extra = value.filter((v) => !known.has(v)); // 저장 못 한 재료도 보이게

  const add = async () => {
    const n = cleanIngredient(text);
    if (!n) return;
    setText('');
    if (!value.includes(n)) onChange([...value, n]);
    if (known.has(n)) { setMsg(`${josa(n, '을', '를')} 골랐어요`); return; }
    if (!family) return;
    const ok = await store.updateFamily({ ingredients: [...custom, n].slice(-60) });
    setMsg(ok ? `${n} 재료를 추가했어요. 가족 모두의 목록에 보여요.` : `${josa(n, '을', '를')} 이번 기록에만 넣었어요. 인터넷이 연결되면 목록에 추가할 수 있어요.`);
  };

  const groups = [...INGREDIENT_GROUPS, ...(custom.length || extra.length ? [{ name: '우리 집 재료', items: [...custom, ...extra] }] : [])];

  return (
    <fieldset className="ing-picker">
      <legend className="label">{title} {value.length > 0 && <span className="sub" style={{ fontWeight: 400 }}>({value.length}개 고름)</span>}</legend>
      {groups.map((g, i) => (
        <div key={g.name} role="group" aria-labelledby={`${id}-g${i}`} className="ing-group">
          <span id={`${id}-g${i}`} className="tiny sub ing-group-h">{g.name}</span>
          <div className="chips">
            {g.items.map((n) => <IngredientChip key={n} name={n} on={value.includes(n)} onToggle={() => toggle(n)} />)}
          </div>
        </div>
      ))}
      {!compact && (
        <div className="ing-add">
          <label htmlFor={`${id}-add`} className="sr-only">재료 직접 추가</label>
          <input id={`${id}-add`} className="input" maxLength={12} placeholder="재료 직접 추가 (예: 연근)" value={text}
            onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          <button type="button" className="btn btn-outline ing-add-btn" disabled={!cleanIngredient(text)} onClick={add}><PlusIcon />추가</button>
        </div>
      )}
      <p className="sr-only" role="status">{msg}</p>
    </fieldset>
  );
}
