// 이유식·유아식 기본 레시피. 아기 음식이라 간(소금·설탕·꿀)은 넣지 않는 것을 기본으로 한다.
export type RecipeType = 'food' | 'meal';
export type Stage = '초기' | '중기' | '후기' | '완료기' | '유아식';

export interface Recipe {
  id: string;
  name: string;
  type: RecipeType;
  stage: Stage;
  minMonth: number;         // 이 개월 수부터
  ingredients: string[];    // 재료로 찾기에 쓰는 주재료
  extra?: string;           // 물·육수 등
  serving: string;          // 1회 양
  minutes: number;
  steps: string[];
  tip?: string;
}

export const STAGE_INFO: Record<Stage, { months: string; texture: string }> = {
  초기: { months: '만 4–6개월', texture: '곱게 간 미음' },
  중기: { months: '만 7–8개월', texture: '알갱이가 조금 있는 죽' },
  후기: { months: '만 9–11개월', texture: '무른밥' },
  완료기: { months: '만 12–15개월', texture: '진밥' },
  유아식: { months: '만 12개월부터', texture: '부드러운 밥과 반찬' }
};

export const STAGES: Stage[] = ['초기', '중기', '후기', '완료기', '유아식'];

/** 아기 개월 수에 맞는 단계 */
export function stageFor(months: number | null): Stage | null {
  if (months == null) return null;
  if (months < 7) return '초기';
  if (months < 9) return '중기';
  if (months < 12) return '후기';
  return '완료기';
}

export const RECIPES: Recipe[] = [
  // 초기
  { id: 'rice-mieum', name: '쌀미음', type: 'food', stage: '초기', minMonth: 4, ingredients: ['쌀'], extra: '물 10배', serving: '30–50g', minutes: 25,
    steps: ['쌀을 30분 불려 곱게 갈아요.', '간 쌀에 물을 10배 붓고 약한 불에서 저으며 끓여요.', '체에 한 번 걸러 덩어리 없이 만들어요.'],
    tip: '첫 이유식은 하루 한 번, 한두 숟가락부터 시작해요.' },
  { id: 'beef-mieum', name: '소고기미음', type: 'food', stage: '초기', minMonth: 5, ingredients: ['쌀', '소고기'], extra: '물 10배', serving: '40–60g', minutes: 30,
    steps: ['소고기 안심을 찬물에 담가 핏물을 빼요.', '삶아서 곱게 다져요. 삶은 물은 육수로 써요.', '쌀가루에 육수를 10배 붓고 고기를 넣어 저으며 끓여요.'],
    tip: '철분이 필요한 시기라 소고기는 일찍 시작하는 편이에요.' },
  { id: 'potato-mieum', name: '감자미음', type: 'food', stage: '초기', minMonth: 5, ingredients: ['쌀', '감자'], extra: '물 10배', serving: '40–60g', minutes: 25,
    steps: ['감자 껍질을 벗기고 쪄서 곱게 으깨요.', '쌀미음을 끓이다가 감자를 넣고 한 번 더 끓여요.', '체에 걸러 부드럽게 만들어요.'] },
  { id: 'zucchini-mieum', name: '애호박미음', type: 'food', stage: '초기', minMonth: 5, ingredients: ['쌀', '애호박'], extra: '물 10배', serving: '40–60g', minutes: 25,
    steps: ['애호박 껍질과 씨를 빼고 쪄요.', '곱게 갈아 쌀미음에 넣어요.', '약한 불에서 2–3분 더 끓여요.'] },
  { id: 'broccoli-mieum', name: '브로콜리미음', type: 'food', stage: '초기', minMonth: 5, ingredients: ['쌀', '브로콜리'], extra: '물 10배', serving: '40–60g', minutes: 25,
    steps: ['브로콜리 꽃 부분만 데쳐요.', '곱게 갈아 쌀미음에 넣어요.', '체에 걸러 줄기 섬유를 빼요.'] },
  { id: 'pumpkin-mieum', name: '단호박미음', type: 'food', stage: '초기', minMonth: 5, ingredients: ['쌀', '단호박'], extra: '물 10배', serving: '40–60g', minutes: 30,
    steps: ['단호박을 쪄서 껍질과 씨를 빼요.', '곱게 으깨 쌀미음에 넣어요.', '저으며 한 번 더 끓여요.'] },
  { id: 'sweetpotato-mieum', name: '고구마미음', type: 'food', stage: '초기', minMonth: 5, ingredients: ['쌀', '고구마'], extra: '물 10배', serving: '40–60g', minutes: 30,
    steps: ['고구마를 쪄서 곱게 으깨요.', '쌀미음에 넣고 저으며 끓여요.', '되면 물을 조금 더 넣어요.'] },

  // 중기
  { id: 'beef-carrot', name: '소고기당근죽', type: 'food', stage: '중기', minMonth: 7, ingredients: ['쌀', '소고기', '당근'], extra: '육수 7배', serving: '70–100g', minutes: 35,
    steps: ['불린 쌀을 반쯤 갈아요.', '소고기는 삶아 잘게 다지고, 당근은 쪄서 다져요.', '쌀에 육수를 7배 붓고 재료를 넣어 저으며 끓여요.'] },
  { id: 'chicken-cabbage', name: '닭고기양배추죽', type: 'food', stage: '중기', minMonth: 7, ingredients: ['쌀', '닭고기', '양배추'], extra: '육수 7배', serving: '70–100g', minutes: 35,
    steps: ['닭가슴살을 삶아 잘게 찢거나 다져요.', '양배추 잎 부분만 데쳐 다져요.', '쌀에 육수를 붓고 재료를 넣어 끓여요.'] },
  { id: 'beef-broccoli', name: '소고기브로콜리죽', type: 'food', stage: '중기', minMonth: 7, ingredients: ['쌀', '소고기', '브로콜리'], extra: '육수 7배', serving: '70–100g', minutes: 35,
    steps: ['소고기를 삶아 다져요.', '브로콜리 꽃 부분을 데쳐 다져요.', '쌀에 육수를 붓고 모두 넣어 저으며 끓여요.'] },
  { id: 'fish-zucchini', name: '흰살생선애호박죽', type: 'food', stage: '중기', minMonth: 7, ingredients: ['쌀', '흰살생선', '애호박'], extra: '물 7배', serving: '70–100g', minutes: 30,
    steps: ['대구 같은 흰살생선을 쪄서 가시를 꼼꼼히 발라요.', '애호박을 쪄서 다져요.', '쌀에 물을 붓고 생선과 애호박을 넣어 끓여요.'],
    tip: '가시는 손으로 한 번 더 만져 확인해요.' },
  { id: 'tofu-spinach', name: '두부시금치죽', type: 'food', stage: '중기', minMonth: 7, ingredients: ['쌀', '두부', '시금치'], extra: '물 7배', serving: '70–100g', minutes: 30,
    steps: ['두부를 데쳐 으깨요.', '시금치 잎만 데쳐 찬물에 헹군 뒤 다져요.', '쌀에 물을 붓고 재료를 넣어 끓여요.'] },
  { id: 'egg-potato', name: '달걀감자죽', type: 'food', stage: '중기', minMonth: 7, ingredients: ['쌀', '달걀', '감자'], extra: '물 7배', serving: '70–100g', minutes: 30,
    steps: ['감자를 쪄서 으깨요.', '쌀죽을 끓이다 감자를 넣어요.', '푼 달걀을 넣고 완전히 익을 때까지 저어요.'],
    tip: '달걀은 처음엔 아주 조금, 완전히 익혀서 줘요.' },
  { id: 'avocado-banana', name: '아보카도바나나 으깸', type: 'food', stage: '중기', minMonth: 7, ingredients: ['아보카도', '바나나'], serving: '30–50g', minutes: 5,
    steps: ['잘 익은 아보카도와 바나나를 같은 양 준비해요.', '포크로 곱게 으깨 섞어요.', '바로 먹여요. 두면 색이 변해요.'] },

  // 후기
  { id: 'beef-mushroom', name: '소고기버섯무른밥', type: 'food', stage: '후기', minMonth: 9, ingredients: ['쌀', '소고기', '버섯', '양파'], extra: '육수 3–5배', serving: '100–150g', minutes: 35,
    steps: ['소고기, 버섯, 양파를 5mm 크기로 다져요.', '쌀에 육수를 3–5배 붓고 끓여요.', '재료를 넣고 쌀알이 퍼질 때까지 익혀요.'] },
  { id: 'chicken-pumpkin', name: '닭고기단호박무른밥', type: 'food', stage: '후기', minMonth: 9, ingredients: ['쌀', '닭고기', '단호박', '당근'], extra: '육수 3–5배', serving: '100–150g', minutes: 35,
    steps: ['닭고기를 삶아 잘게 다져요.', '단호박과 당근을 작게 썰어요.', '쌀에 육수를 붓고 모두 넣어 푹 익혀요.'] },
  { id: 'apple-sweetpotato', name: '사과고구마 으깸', type: 'food', stage: '후기', minMonth: 9, ingredients: ['고구마', '사과'], serving: '50–80g', minutes: 20,
    steps: ['고구마를 쪄서 으깨요.', '사과를 껍질 벗겨 강판에 갈아요.', '둘을 섞어요. 간식으로 좋아요.'] },
  { id: 'banana-oat', name: '바나나오트밀죽', type: 'food', stage: '후기', minMonth: 9, ingredients: ['오트밀', '바나나'], extra: '물 5배', serving: '80–120g', minutes: 10,
    steps: ['오트밀에 물을 5배 붓고 저으며 끓여요.', '바나나를 으깨 넣어요.', '한 번 더 끓여 식혀요.'] },
  { id: 'tofu-bokchoy', name: '두부청경채무른밥', type: 'food', stage: '후기', minMonth: 9, ingredients: ['쌀', '두부', '청경채'], extra: '물 3–5배', serving: '100–150g', minutes: 30,
    steps: ['청경채 잎을 데쳐 다져요.', '두부를 작게 깍둑썰기해요.', '쌀에 물을 붓고 재료를 넣어 무르게 익혀요.'] },

  // 완료기
  { id: 'beef-veg-rice', name: '소고기채소진밥', type: 'food', stage: '완료기', minMonth: 12, ingredients: ['쌀', '소고기', '애호박', '당근', '양파'], extra: '물 2배', serving: '120–180g', minutes: 35,
    steps: ['채소를 7mm 크기로 썰어요.', '소고기를 다져 먼저 볶아요.', '불린 쌀과 채소, 물 2배를 넣어 진밥으로 지어요.'] },
  { id: 'chicken-broccoli-rice', name: '닭고기브로콜리진밥', type: 'food', stage: '완료기', minMonth: 12, ingredients: ['쌀', '닭고기', '브로콜리', '파프리카'], extra: '물 2배', serving: '120–180g', minutes: 35,
    steps: ['닭고기와 채소를 작게 썰어요.', '불린 쌀에 재료와 물 2배를 넣어요.', '뜸을 충분히 들여 부드럽게 지어요.'] },

  // 유아식
  { id: 'beef-radish-soup', name: '소고기무국', type: 'meal', stage: '유아식', minMonth: 12, ingredients: ['소고기', '무'], extra: '물, 다진 마늘 약간', serving: '국 100ml', minutes: 30,
    steps: ['소고기와 무를 작게 나박썰기해요.', '냄비에 소고기를 볶다가 무를 넣어 볶아요.', '물을 붓고 무가 투명해질 때까지 끓여요.'],
    tip: '간은 아주 약하게 하거나 하지 않아요.' },
  { id: 'egg-fried-rice', name: '달걀채소볶음밥', type: 'meal', stage: '유아식', minMonth: 12, ingredients: ['쌀', '달걀', '당근', '애호박', '양파'], serving: '밥 100–120g', minutes: 15,
    steps: ['채소를 잘게 다져 기름 약간에 볶아요.', '밥을 넣고 고루 볶아요.', '푼 달걀을 넣어 완전히 익혀요.'] },
  { id: 'chicken-potato', name: '닭고기감자조림', type: 'meal', stage: '유아식', minMonth: 12, ingredients: ['닭고기', '감자', '당근'], extra: '물, 아기 간장 아주 조금', serving: '반찬 50–70g', minutes: 30,
    steps: ['닭고기, 감자, 당근을 한입 크기로 썰어요.', '물을 자작하게 붓고 감자가 익을 때까지 졸여요.', '간은 아주 약하게 해요.'] },
  { id: 'tofu-egg', name: '두부달걀부침', type: 'meal', stage: '유아식', minMonth: 12, ingredients: ['두부', '달걀'], serving: '반찬 50g', minutes: 15,
    steps: ['두부를 손가락 크기로 썰어 물기를 빼요.', '푼 달걀을 입혀요.', '약한 불에서 앞뒤로 노릇하게 부쳐요.'],
    tip: '손으로 집어 먹는 연습에 좋아요.' },
  { id: 'broccoli-omelet', name: '브로콜리치즈오믈렛', type: 'meal', stage: '유아식', minMonth: 12, ingredients: ['달걀', '브로콜리', '아기치즈'], serving: '반찬 50–70g', minutes: 15,
    steps: ['브로콜리를 데쳐 잘게 다져요.', '달걀에 브로콜리를 섞어요.', '팬에 붓고 아기치즈를 올려 반 접어 익혀요.'] },
  { id: 'spinach-namul', name: '시금치나물', type: 'meal', stage: '유아식', minMonth: 12, ingredients: ['시금치'], extra: '참기름, 깨 약간', serving: '반찬 30g', minutes: 10,
    steps: ['시금치를 데쳐 찬물에 헹궈요.', '물기를 짜고 2cm 길이로 썰어요.', '참기름과 간 깨를 조금 넣어 무쳐요.'] },
  { id: 'sweetpotato-cheese-ball', name: '고구마치즈볼', type: 'meal', stage: '유아식', minMonth: 12, ingredients: ['고구마', '아기치즈'], serving: '간식 3–4개', minutes: 20,
    steps: ['고구마를 쪄서 으깨요.', '아기치즈를 작게 잘라 고구마로 감싸 동그랗게 빚어요.', '팬이나 에어프라이어에 살짝 데워요.'] },
  { id: 'beef-cabbage-bowl', name: '소고기양배추덮밥', type: 'meal', stage: '유아식', minMonth: 12, ingredients: ['쌀', '소고기', '양배추', '양파'], extra: '물, 전분물 약간', serving: '밥 100g + 덮밥 소스', minutes: 20,
    steps: ['소고기, 양배추, 양파를 잘게 썰어 볶아요.', '물을 조금 붓고 끓이다 전분물로 걸쭉하게 해요.', '밥 위에 얹어요.'] },
  { id: 'fish-veg-jeon', name: '흰살생선채소전', type: 'meal', stage: '유아식', minMonth: 12, ingredients: ['흰살생선', '애호박', '당근', '달걀'], serving: '반찬 3–4장', minutes: 20,
    steps: ['생선살의 가시를 바르고 곱게 다져요.', '채소를 다져 생선, 달걀과 섞어요.', '한 숟가락씩 떠서 약한 불에 부쳐요.'] },
  { id: 'cucumber-salad', name: '오이사과 샐러드', type: 'meal', stage: '유아식', minMonth: 12, ingredients: ['오이', '사과'], extra: '플레인 요거트', serving: '간식 50g', minutes: 5,
    steps: ['오이 껍질과 씨를 빼고 작게 썰어요.', '사과도 같은 크기로 썰어요.', '플레인 요거트에 버무려요.'] }
];

/** 재료로 찾기: 고른 재료가 많이 들어간 순, 같으면 빠진 재료가 적은 순 */
export function matchRecipes(list: Recipe[], picked: string[]) {
  if (picked.length === 0) return list.map((r) => ({ r, hit: 0, miss: r.ingredients.length }));
  return list
    .map((r) => {
      const hit = r.ingredients.filter((i) => picked.includes(i)).length;
      return { r, hit, miss: r.ingredients.length - hit };
    })
    .filter((x) => x.hit > 0)
    .sort((a, b) => b.hit - a.hit || a.miss - b.miss);
}
