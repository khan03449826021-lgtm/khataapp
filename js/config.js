// Yeh dono cheezen PUBLIC hain (raaz nahi). Data ki hifazat Supabase ke
// security rules (supabase/schema.sql) aur login se hoti hai.
// Yahan secret / service_role key KABHI na likhein.
export const CONFIG = {
  SUPABASE_URL: 'https://lzsksobzimrtrozsiche.supabase.co',
  SUPABASE_KEY: 'sb_publishable_7jvMNN8fqa7aQa2qANdIDg_bt1LztBa',
  AUTOLOCK_MS: 60 * 1000, // app 1 minute se zyada chhup jaye to PIN dobara maange
  PAGE_SIZE: 50,          // khata mein ek baar mein kitni lines
};
