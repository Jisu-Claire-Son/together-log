/** 받침 여부에 따라 조사 고르기: josa('엄마','이','가') → '엄마가' */
export function josa(word: string, withBatchim: string, without: string) {
  const c = word.trim().charCodeAt(word.trim().length - 1);
  if (c >= 0xac00 && c <= 0xd7a3) return word + ((c - 0xac00) % 28 ? withBatchim : without);
  return word + without;
}
/** '하율' → '하율이네', '서아' → '서아네' */
export const familyOf = (baby: string) => josa(baby, '이네', '네');
