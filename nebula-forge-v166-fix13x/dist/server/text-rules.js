// Rules for text one player writes and other players read: names, guild names, notices and chat.
// The screens escape what they draw; these rules keep invisible, misleading and abusive text out of the records.

// Characters nobody can see, or that reorder the text around them (they hide what a line really says).
// U+200D (emoji joiner) and the variation selectors stay: emoji need them.
const HIDDEN=/[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B\u200C\u200E\u200F\u2028-\u202F\u205F-\u206F\u2800\u3164\uFEFF\uFFA0\uFFF9-\uFFFB\u{E0000}-\u{E007F}]/gu;
const CONTROL=/[\u0000-\u001F\u007F-\u009F]/u;
// Text as it is stored: no hidden characters, no stacked accents ("zalgo"), single spaces at the ends removed.
// Returns null when the text carries control characters.
export function cleanText(value){
 if(typeof value!=='string'||CONTROL.test(value))return null;
 return value.replace(HIDDEN,'').replace(/(\p{M}{2})\p{M}+/gu,'$1').trim();
}
const compact=value=>String(value||'').normalize('NFKC').toLowerCase();
// Match unambiguous expressions, including punctuation, symbols and accents put between Korean syllables.
export function prohibitedChat(text){
 const joined=compact(text).replace(/[\s\p{P}\p{S}\p{M}\p{Cf}\u115F\u1160\u3164\uFFA0]/gu,'');
 return ['씨발','시발놈','개새끼','병신새끼','꺼져죽어','죽여버리겠'].some(word=>joined.includes(word));
}
// Names a player may newly take: Korean, English letters, digits, Japanese and Chinese characters,
// with spaces, _ and - between them. Look-alike letters of other alphabets and invisible "letters"
// (the Hangul fillers) are not accepted. Names registered earlier are not re-checked.
// (NFKC writes a lone ㅋ as the jamo U+110F, so the jamo ranges are listed without their two invisible fillers.)
const NAME_LETTERS='A-Za-z0-9가-힣\\u1100-\\u115E\\u1161-\\u11FF\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}ー';
const NAME=new RegExp('^['+NAME_LETTERS+' _-]+$','u');
export const normalName=value=>typeof value==='string'?value.normalize('NFKC').trim().replace(/\s+/gu,' '):'';
// The name without its separators, lower case: two names that differ only by spaces, _ or - are the same name.
export const nameSkeleton=name=>name.toLowerCase().replace(/[ _-]/g,'');
// The same skeleton computed by the database (drizzle/0017 indexes this expression).
export const SKELETON_SQL="REPLACE(REPLACE(REPLACE(name_key,' ',''),'_',''),'-','')";
// Names that read as the operator or the system.
const RESERVED_PARTS=['운영자','운영팀','관리자','개발자','공식계정','성운의모루','아르데온','별의계승자','admin','gamemaster','moderator','nebulaforge','ardeon'];
const RESERVED_WHOLE=['gm','운영','공식','공지','시스템','system','official','staff','null','undefined'];
export function reservedName(name){
 const key=nameSkeleton(name);
 return RESERVED_WHOLE.includes(key)||RESERVED_PARTS.some(word=>key.includes(word));
}
// Why a new name (2~12 characters for a knight, 1~12 for a guild) is refused, or null when it may be taken.
export function nameProblem(name,least=2){
 const length=Array.from(name).length;
 if(length<least||length>12||!NAME.test(name)||Array.from(nameSkeleton(name)).length<Math.min(2,least))return 'format';
 if(reservedName(name)||prohibitedChat(name))return 'reserved';
 return null;
}
