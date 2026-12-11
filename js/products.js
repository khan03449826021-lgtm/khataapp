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
  ['ماش کی دال', ['maash', 'mash', 'daal maash']],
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
