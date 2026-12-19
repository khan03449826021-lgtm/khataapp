// Maal ke naam ka Urdu <-> Roman. Aam cheezon ki chhoti si lughat (dictionary) hai.
// Jo lafz is mein nahi, woh jaisa likha waisa dikhta hai; us ke liye form mein "Urdu naam" ka khana hai.
// Naya lafz jodna ho to ITEMS mein ek line barhayein: [Urdu, [roman/english naam...]].
// Pehla roman naam English mein dikhaya jata hai.
import { normDigits } from './util.js';

const ITEMS = [
  ['آٹا', ['atta', 'aata', 'ata', 'flour', 'wheat flour']],
  ['چینی', ['cheeni', 'chini', 'chinee', 'sugar']],
  ['چائے', ['chaye', 'chai', 'chay', 'chaay', 'tea']],
  ['چائے پتی', ['chai patti', 'chaye patti', 'tea leaves', 'patti']],
  ['ڈالڈا', ['dalda', 'dalda ghee']],
  ['گھی', ['ghee', 'desi ghee', 'banaspati']],
  ['تیل', ['tel', 'oil', 'cooking oil', 'kitchen oil']],
  ['چاول', ['chawal', 'chaawal', 'rice', 'basmati']],
  ['دال', ['daal', 'dal', 'dall', 'pulses']],
  ['دال چنا', ['daal chana', 'dal chana', 'chana dal']],
  ['چنے', ['chanay', 'chane', 'channa', 'chickpeas']],
  ['مسور کی دال', ['masoor', 'masoor dal', 'daal masoor']],
  ['مونگ کی دال', ['moong', 'moong dal', 'daal moong', 'mung']],
  ['ماش کی دال', ['daal maash', 'maash dal', 'mash dal', 'urad dal']],
  ['نمک', ['namak', 'salt']],
  ['مرچ', ['mirch', 'mirchi', 'lal mirch', 'red chilli', 'chilli']],
  ['ہلدی', ['haldi', 'turmeric']],
  ['مصالحہ', ['masala', 'masalay', 'spices']],
  ['دودھ', ['doodh', 'dudh', 'milk']],
  ['دہی', ['dahi', 'yogurt', 'curd']],
  ['مکھن', ['makhan', 'butter']],
  ['انڈے', ['anday', 'ande', 'eggs', 'egg']],
  ['آلو', ['aloo', 'alu', 'potato', 'potatoes']],
  ['پیاز', ['pyaz', 'piyaz', 'pyaaz', 'onion', 'onions']],
  ['ٹماٹر', ['tamatar', 'tomato', 'tomatoes']],
  ['لہسن', ['lehsan', 'lahsan', 'garlic']],
  ['ادرک', ['adrak', 'ginger']],
  ['صابن', ['sabun', 'saabun', 'soap']],
  ['سرف', ['surf', 'washing powder', 'detergent']],
  ['ماچس', ['machis', 'matchbox', 'match box']],
  ['بسکٹ', ['biscuit', 'biscuits', 'biskut']],
  ['ڈبل روٹی', ['double roti', 'dabal roti', 'bread']],
  ['روٹی', ['roti']],
  ['چپس', ['chips']],
  ['جوس', ['juice']],
  ['پانی', ['pani', 'paani', 'water']],
  ['کولڈ ڈرنک', ['cold drink', 'cold drinks', 'soft drink', 'cola']],
  ['گیس', ['gas']],
  ['گیس سلنڈر', ['gas cylinder', 'gas cyclinder', 'gas silinder', 'lpg cylinder', 'lpg']],
  ['خالی سلنڈر', ['empty cylinder', 'khali cylinder']],
  ['سلنڈر', ['cylinder', 'cyclinder', 'cylender', 'silinder', 'silender']],
  ['گیس ریفل', ['gas refill', 'refill']],
  ['ریگولیٹر', ['regulator', 'regulater']],
  ['گیس پائپ', ['gas pipe']],
  ['پائپ', ['pipe', 'paip']],
  ['چولہا', ['chulha', 'chula', 'stove']],
  ['لائٹر', ['lighter']],
  ['کوئلہ', ['koyla', 'koila', 'coal']],
  ['لکڑی', ['lakri', 'lakdi', 'wood']],
  ['مٹی کا تیل', ['mitti ka tel', 'kerosene', 'kerosine']],
  ['بیٹری', ['battery', 'cell']],
  ['ماش', ['maash', 'mash', 'urad']],
  ['گندم', ['gandum', 'gehun', 'wheat']],
  ['میدہ', ['maida', 'maidah', 'refined flour']],
  ['سوجی', ['suji', 'sooji', 'semolina']],
  ['بیسن', ['besan', 'gram flour']],
  ['مکئی', ['makai', 'maize', 'corn']],
  ['دلیہ', ['daliya', 'dalia', 'oats']],
  ['سویاں', ['seviyan', 'sewiyan', 'vermicelli']],
  ['باسمتی چاول', ['basmati chawal', 'basmati rice']],
  ['ٹوٹا چاول', ['tota chawal', 'broken rice']],
  ['ثابت مسور', ['sabut masoor', 'whole masoor']],
  ['ثابت مونگ', ['sabut moong', 'whole moong']],
  ['لوبیا', ['lobia', 'lobiya', 'black eyed beans']],
  ['چھولے', ['chole', 'cholay', 'kabuli chana', 'chhole']],
  ['کالا چنا', ['kala chana', 'black chana']],
  ['راجما', ['rajma', 'kidney beans']],
  ['کوکنگ آئل', ['cooking oil packet', 'banaspati oil']],
  ['سرسوں کا تیل', ['sarson ka tel', 'mustard oil']],
  ['گڑ', ['gur', 'jaggery']],
  ['خشک دودھ', ['khushk doodh', 'milk powder', 'powder milk']],
  ['لال مرچ', ['laal mirch', 'red chili powder']],
  ['کالی مرچ', ['kali mirch', 'black pepper']],
  ['دھنیا', ['dhaniya', 'coriander']],
  ['زیرہ', ['zeera', 'jeera', 'cumin']],
  ['گرم مصالحہ', ['garam masala']],
  ['بھوسا', ['bhoosa', 'bhusa', 'bhosa', 'fodder', 'straw']],
  ['کھل', ['khal', 'oil cake', 'cattle cake']],
  ['بنولہ', ['binola', 'banola', 'cotton seed']],
  ['چوکر', ['chokar', 'bran']],
  ['ونڈا', ['wanda', 'vanda', 'cattle feed']],
  ['موم بتی', ['mom batti', 'candle']],
  ['پچھلا حساب', ['opening balance', 'pichla hisab', 'pichla hisaab', 'purana hisab']],
];

export const OPENING = { en: 'Opening balance', ur: 'پچھلا حساب' };

const norm = (s) => normDigits(s).toLowerCase().replace(/[^a-z0-9؀-ۿ\s]/g, ' ').replace(/\s+/g, ' ').trim();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const toUr = new Map();
const toEn = new Map();
for (const [ur, aliases] of ITEMS) {
  for (const a of aliases) toUr.set(norm(a), ur);
  toUr.set(norm(ur), ur);
  toEn.set(norm(ur), cap(aliases[0]));
}

export const hasUrdu = (s) => /[؀-ۿ]/.test(s || '');

// Lafz ba lafz tarjuma (lamba jumla pehle). Kuch na mile to null.
function translate(name, map) {
  const n = norm(name);
  if (!n) return null;
  if (map.has(n)) return map.get(n);
  const words = n.split(' ');
  const out = [];
  let hit = false;
  for (let i = 0; i < words.length;) {
    let done = false;
    for (let len = Math.min(3, words.length - i); len >= 1; len--) {
      const key = words.slice(i, i + len).join(' ');
      if (map.has(key)) { out.push(map.get(key)); i += len; hit = true; done = true; break; }
    }
    if (!done) { out.push(words[i]); i += 1; }
  }
  return hit ? out.join(' ') : null;
}

export const urduFor = (name) => translate(name, toUr);
export const romanFor = (urdu) => translate(urdu, toEn);

// Screen par kya dikhana hai: zaban ke hisaab se
export function displayProduct(row, lang) {
  const name = (row && row.product_name) || '';
  if (lang === 'ur') {
    const saved = row && row.product_name_ur && String(row.product_name_ur).trim();
    return saved || urduFor(name) || name;
  }
  return hasUrdu(name) ? (romanFor(name) || name) : name;
}

// Form ki suggestion list ke liye aam naam
export const suggestionNames = () => ITEMS.filter(([ur]) => ur !== OPENING.ur).map(([, a]) => cap(a[0]));

// Maal chunne ki list (form mein "▾" dabane par): gharoh ke hisaab se, sab Urdu mein.
// Har naam ITEMS mein hona zaroori hai (unit test jaanchta hai).
const GROUPS = [
  ['pk_grain', ['آٹا', 'چاول', 'باسمتی چاول', 'ٹوٹا چاول', 'گندم', 'میدہ', 'سوجی', 'بیسن', 'مکئی', 'دلیہ', 'سویاں']],
  ['pk_pulse', ['دال چنا', 'ماش', 'ماش کی دال', 'مسور کی دال', 'مونگ کی دال', 'ثابت مسور', 'ثابت مونگ', 'لوبیا', 'چھولے', 'کالا چنا', 'چنے', 'راجما']],
  ['pk_daily', ['چینی', 'چائے پتی', 'گھی', 'ڈالڈا', 'کوکنگ آئل', 'تیل', 'سرسوں کا تیل', 'نمک', 'گڑ', 'دودھ', 'خشک دودھ', 'انڈے']],
  ['pk_spice', ['لال مرچ', 'کالی مرچ', 'ہلدی', 'دھنیا', 'زیرہ', 'گرم مصالحہ', 'مصالحہ', 'لہسن', 'ادرک']],
  ['pk_veg', ['آلو', 'پیاز', 'ٹماٹر']],
  ['pk_gas', ['گیس', 'گیس سلنڈر', 'خالی سلنڈر', 'گیس ریفل', 'ریگولیٹر', 'گیس پائپ', 'چولہا', 'لائٹر', 'کوئلہ', 'لکڑی', 'مٹی کا تیل']],
  ['pk_fodder', ['بھوسا', 'کھل', 'بنولہ', 'چوکر', 'ونڈا']],
  ['pk_other', ['ماچس', 'صابن', 'سرف', 'بسکٹ', 'ڈبل روٹی', 'پانی', 'کولڈ ڈرنک', 'بیٹری', 'موم بتی']],
];

// [{key, items:[{ur, en}]}] - en = wohi roman naam jo database mein jata hai
export const pickerGroups = () => GROUPS.map(([key, list]) => ({
  key,
  items: list.map((ur) => ({ ur, en: toEn.get(norm(ur)) || ur })),
}));
