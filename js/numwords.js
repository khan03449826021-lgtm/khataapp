// Bole hue adad ko number banata hai: "2250", "۲۲۵۰", "دو ہزار دو سو پچاس", "two thousand two hundred fifty",
// "ڈھائی", "ساڑھے تین سو", "2 hazaar" waghera. Samajh na aaye to null.
import { normDigits } from './util.js';

const UR = {};
const urList = ['ایک', 'دو', 'تین', 'چار', 'پانچ', 'چھ', 'سات', 'آٹھ', 'نو', 'دس', 'گیارہ', 'بارہ', 'تیرہ', 'چودہ', 'پندرہ', 'سولہ', 'سترہ', 'اٹھارہ', 'انیس', 'بیس',
  'اکیس', 'بائیس', 'تئیس', 'چوبیس', 'پچیس', 'چھبیس', 'ستائیس', 'اٹھائیس', 'انتیس', 'تیس', 'اکتیس', 'بتیس', 'تینتیس', 'چونتیس', 'پینتیس', 'چھتیس', 'سینتیس', 'اڑتیس', 'انتالیس', 'چالیس',
  'اکتالیس', 'بیالیس', 'تینتالیس', 'چوالیس', 'پینتالیس', 'چھیالیس', 'سینتالیس', 'اڑتالیس', 'انچاس', 'پچاس', 'اکیاون', 'باون', 'ترپن', 'چون', 'پچپن', 'چھپن', 'ستاون', 'اٹھاون', 'انسٹھ', 'ساٹھ',
  'اکسٹھ', 'باسٹھ', 'تریسٹھ', 'چونسٹھ', 'پینسٹھ', 'چھیاسٹھ', 'سڑسٹھ', 'اڑسٹھ', 'انہتر', 'ستر', 'اکہتر', 'بہتر', 'تہتر', 'چوہتر', 'پچھتر', 'چھہتر', 'ستتر', 'اٹھہتر', 'اناسی', 'اسی',
  'اکیاسی', 'بیاسی', 'تراسی', 'چوراسی', 'پچاسی', 'چھیاسی', 'ستاسی', 'اٹھاسی', 'نواسی', 'نوے', 'اکیانوے', 'بانوے', 'ترانوے', 'چورانوے', 'پچانوے', 'چھیانوے', 'ستانوے', 'اٹھانوے', 'ننانوے'];

// Likhai ke chhote farq (ی/ے، ہ/ھ، ک وغیرہ) ek jaise kar dete hain
const norm = (w) => w
  .replace(/[ً-ٰٟ‌‍]/g, '')
  .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/ۃ|ہ|ھ|ه/g, 'ہ').replace(/[ۓے]/g, 'ے').replace(/أ|إ|آ/g, 'ا')
  .replace(/ئ/g, 'ی').replace(/ٹھ/g, 'ٹھ');
urList.forEach((w, i) => { UR[norm(w)] = i + 1; });
// aam mutabadil likhaiyan
Object.assign(UR, { [norm('چھے')]: 6, [norm('پانج')]: 5, [norm('اٹھ')]: 8, [norm('چوّن')]: 54, [norm('تیئیس')]: 23, [norm('نوہ')]: 9, [norm('سوا')]: 0.25, [norm('آدھا')]: 0.5, [norm('آدھی')]: 0.5, [norm('پون')]: 0.75, [norm('ڈیڑھ')]: 1.5, [norm('ڈھائی')]: 2.5, [norm('اڑھائی')]: 2.5 });

const MULT = { [norm('سو')]: 100, [norm('ہزار')]: 1000, [norm('لاکھ')]: 100000, [norm('کروڑ')]: 10000000,
  hundred: 100, thousand: 1000, lakh: 100000, lac: 100000, crore: 10000000, million: 1000000 };

const EN = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

const HALF_PLUS = norm('ساڑھے'), HALF_PLUS2 = norm('ساڑھے').replace('ڑھ', 'ڑھ');

export function parseSpokenNumber(input) {
  const raw = normDigits(String(input ?? '')).replace(/(\d),(\d)/g, '$1$2');
  const tokens = raw.toLowerCase().split(/[\s\-]+/).map((x) => x.replace(/[.,،؟?!۔]+$/g, '')).filter(Boolean);
  let total = 0, cur = 0, seen = false, plusHalf = false, lastWasSawa = false;
  for (const tok0 of tokens) {
    const tok = /^[a-z0-9.]+$/.test(tok0) ? tok0 : norm(tok0);
    if (/^\d+(\.\d+)?$/.test(tok)) { cur += Number(tok); seen = true; plusHalf = false; continue; }
    if (tok === 'and' || tok === 'اور' || tok === 'rupees' || tok === 'rupee' || tok === 'rs' || tok === 'روپے' || tok === 'روپیہ' || tok === 'روپیے') continue;
    if (tok === HALF_PLUS || tok === 'ساڑھے' || tok === norm('ساڑے') || tok === 'ساڑھے') { plusHalf = true; continue; }
    if (tok === 'half') { cur += 0.5; seen = true; continue; }
    if (tok in MULT) {
      const m = MULT[tok];
      if (lastWasSawa && cur === 0.25) cur = 1.25;
      const base = cur === 0 && !seen ? 1 : (cur === 0 ? 1 : cur);
      if (m >= 1000) { total += base * m; cur = 0; } else cur = base * m;
      seen = true; lastWasSawa = false; continue;
    }
    let n;
    if (tok in EN) n = EN[tok]; else if (tok in UR) n = UR[tok];
    if (n === undefined) continue;
    if (n === 0.25) { lastWasSawa = true; cur += 0.25; seen = true; continue; }
    lastWasSawa = false;
    cur += n + (plusHalf ? 0.5 : 0);
    plusHalf = false; seen = true;
  }
  if (!seen) return null;
  const v = Math.round((total + cur) * 1000) / 1000;
  return v > 0 ? v : null;
}
