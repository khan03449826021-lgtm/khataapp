// Miqdaar ke saath likhne wali naap (kilo, bori...). Database mein sirf key (jaise 'kilo') save hoti hai.
export const UNITS = [
  ['kilo', 'کلو', 'kilo'],
  ['gram', 'گرام', 'gram'],
  ['bori', 'بوری', 'bori'],
  ['darjan', 'درجن', 'dozen'],
  ['packet', 'پیکٹ', 'packet'],
  ['litre', 'لیٹر', 'litre'],
];
export const unitKeys = () => UNITS.map((u) => u[0]);
// lang: 'ur' ya 'en'. Na-maloom ya khali key par '' wapas.
export function unitLabel(key, lang) {
  const u = UNITS.find((x) => x[0] === key);
  return u ? (lang === 'ur' ? u[1] : u[2]) : '';
}
export const cleanUnit = (key) => (unitKeys().includes(key) ? key : null);
