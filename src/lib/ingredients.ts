// 이유식·유아식 재료. 기본 목록 + 가족이 추가한 재료(families.ingredients)
export const INGREDIENT_GROUPS: { name: string; items: string[] }[] = [
  { name: '곡류·감자', items: ['쌀', '찹쌀', '오트밀', '감자', '고구마'] },
  { name: '고기·생선·달걀', items: ['소고기', '닭고기', '흰살생선', '달걀', '두부'] },
  { name: '채소', items: ['당근', '브로콜리', '애호박', '단호박', '양배추', '시금치', '청경채', '무', '양파', '오이', '버섯', '파프리카'] },
  { name: '과일', items: ['사과', '배', '바나나', '아보카도'] },
  { name: '그 밖', items: ['아기치즈'] }
];

export const DEFAULT_INGREDIENTS = INGREDIENT_GROUPS.flatMap((g) => g.items);

/** 기본 재료 + 가족 재료(중복 없이) */
export function allIngredients(custom: string[] | undefined) {
  const out = [...DEFAULT_INGREDIENTS];
  for (const c of custom ?? []) if (!out.includes(c)) out.push(c);
  return out;
}

export const cleanIngredient = (s: string) => s.replace(/[,\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 12);
