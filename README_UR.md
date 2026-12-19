# Digital Khata: istemal aur install ki hidayat (Roman Urdu)

Yeh ek installable web app (PWA) hai. Phone ki home screen par apne icon ke saath khulti hai.
Hisaab Supabase (free plan) mein mehfooz hota hai. Koi paid plan nahi chahiye.

## Is folder mein kya hai
- `index.html`, `css/`, `js/`, `icons/`, `manifest.webmanifest`, `sw.js`: poori app.
- `supabase/schema.sql`: database ke tables, hisaab ka view aur security qawaid.
- `js/config.js`: aap ka Supabase URL aur public key (pehle se lagi hui).

## Qadam 1: Database banayein (Supabase, ek baar)
1. supabase.com par apna project `digital-khata` kholein.
2. Left menu mein **SQL Editor** -> **New query**.
3. `supabase/schema.sql` ki poori file kholein, sab copy karein, SQL Editor mein paste karein, **Run** dabayein.
4. Neeche "Success. No rows returned" aana chahiye. (Dobara chalane se koi nuqsan nahi.)
5. **Table Editor** mein `customers`, `transactions`, `payments` nazar aane chahiyen.
6. **Authentication -> Users** mein sirf aap ka ek user hona chahiye. Naye sign-up band rakhein
   (Authentication -> Sign In / Providers mein "Allow new users to sign up" band).

## Qadam 2: App ko GitHub par rakhein (GitHub Desktop)
1. GitHub Desktop -> **File -> New repository**. Naam `khata`. Local path koi bhi folder.
2. Is zip ki **saari files aur folders** (sirf `README_UR.md` chhod sakte hain) us repository folder mein copy karein.
   `index.html` seedha repository ke andar honi chahiye, kisi aur folder ke andar nahi.
3. GitHub Desktop mein **Commit to main**, phir **Publish repository**.
   **"Keep this code private" ka tick hata dein** (free hosting ke liye repository public chahiye).
   Public hone se hisaab ko koi khatra nahi: hisaab GitHub par nahi, Supabase mein hai.
4. github.com par apni repository kholein -> **Settings -> Pages** -> Branch: `main`, folder: `/ (root)` -> **Save**.
5. 1 se 3 minute baad link ban jayega: `https://AAPKA-USERNAME.github.io/khata/`
   (GitHub ki free shartein dekh lein: mere ilm ke mutabiq public repository par Pages free hai.)

## Qadam 3: Phone mein install
1. Android Chrome mein woh link kholein.
2. Chrome ke menu (teen nuqte) -> **Install app** ya **Add to Home screen**.
3. Home screen par "کھاتہ" ka icon aa jayega.

## Pehli baar istemal
1. Email aur password (jo Supabase mein malik ke liye banaya) **sirf ek baar** likhein.
2. 4 ya 6 hindson ka PIN banayein. Aaj ke baad roz sirf PIN.
3. **Settings -> Hifazat ki jaanch -> Jaanch karein.** Tick wala sabz paigham aana chahiye.
   **Is ke baad hi asli hisaab daalein.**
4. Purani copy ka hisaab: **Naya gahak** banate waqt "Pichla hisaab" mein baqi raqam likhein.

## Roz ka kaam
- Customer ke naam par tap -> uski poori sheet.
- **Maal likhein**: chiz, miqdaar, rate. Total khud banta hai. Chahein to usi waqt di hui raqam bhi likhein.
- **Raqam wasool karein**: jama ki raqam. Baqi khud update hota hai.
- Kisi line par tap karke tabdeel ya mita sakte hain. Mitane se pehle poochha jata hai, aur entry asal mein
  mitati nahi (chhup jati hai).
- Agar customer zyada paisay de de to "Advance" (neela) dikhta hai.

## Backup (zaroori)
Free plan mein Supabase khud backup nahi banata. **Hafte mein ek baar** Settings -> Backup se
"Mukammal backup (JSON)" aur "Excel/CSV" bana kar WhatsApp ya email par bhej lein.

## Sachchi baatein (hudood)
- **Internet chahiye.** Bina internet ke app khulti hai lekin hisaab nahi dikhta aur entry nahi hoti.
  Saaf "dobara koshish" ka paigham aata hai.
- **7 din na chalane par free project ruk jata hai.** Data nahi jata. Supabase email bhejta hai;
  dashboard mein "Resume project" dabayein. Lambi chhutti se pehle app ek baar khol lein.
- **PIN ek lock hai.** Phone mein sirf encrypted login rakha hota hai. Agar koi aap ka phone le kar technical
  tareeqon se andar ka data nikale to 4 ہندسوں ka PIN zor se toda ja sakta hai. 6 ہندسے behtar hain.
  Phone kho jaye to Supabase -> Authentication -> Users mein apne user ka password badal dein.
- **Fingerprint unlock nahi** (web app mein mushkil hai).
- **Awaz se entry (Urdu voice)** is version mein nahi hai.
- Customer ko mitane ka option nahi (hisaab ka record bachane ke liye).

## Update karna
Files badlein -> GitHub Desktop mein **Commit** aur **Push origin**. Phone par app agli baar internet se nayi ho jati hai.

## Kabhi na karein
- Supabase ki **secret / service_role key** kisi file ya GitHub par na likhein.
- Database ka password kisi ko na dein.

---
## Naya (v3): Bill system aur Urdu maal ke naam

* Har customer ke andar **bill** hote hain (jaise har mahine ka). "Naya bill" dabayen, maal likhein; har bill ke neeche **Total price / Total paid / Unpaid** nazar aata hai.
* Har bill ke neeche 4 button: Add product, Receive payment, Edit, Delete. Bill delete karne se uska maal aur jama raqam bhi hisaab se nikal jati hai (data database mein chhupa rehta hai, mitta nahi).
* Urdu zaban mein maal ke naam Urdu mein dikhte hain. Aam cheezon (atta, chaye, dalda, cylinder...) ki dictionary `js/products.js` mein hai. Jo naam wahan nahi, uske liye form mein "Urdu naam" likh dein; woh yaad rakha jata hai.
* Purana hisaab: har customer ka purana saara maal aur jama "Bill 1" mein chala jata hai. Raqam wahi rehti hai.

### Update ka tareeqa
1. App mein Settings -> Backup (JSON) download karein.
2. Supabase -> SQL Editor mein nayi `supabase/schema.sql` poori paste karke Run karein ("Success" aana chahiye).
3. Zip ki saari files `khataapp` folder mein Replace karein, GitHub Desktop mein Commit to main, phir Push origin.
4. Phone/browser mein app dobara kholein (zaroorat ho to ek baar refresh).

### v4
* Bill ke neeche kaarden chhote, jadwal ka font bada. Bill ke andar se "Receive payment" hata diya (upar wala button istemal karein, usmein bill chun sakte hain).
* Har bill par "Download bill": bill ki tasveer (PNG) ban kar download hoti hai, zaban ke mutabiq (Urdu/English).

### v5 (sirf Settings badli)
* "Customer ka poora khata": customer chunein, PDF ya Excel dabayein (shuru se ab tak ke saare bill, baqaya, jama).
* "Sab customers ka khulasa": Excel aur CSV (ab BOM ke saath, Excel mein Urdu sahi).
* "Complete backup": Download ya Share (Share se Google Drive chun sakte hain).
* Supabase mein kuch chalane ki zaroorat nahi, sirf GitHub par files badlein.

## v7 — مقدار کے ساتھ ناپ (کلو، بوری…)
- مال لکھتے وقت "ناپ (اختیاری)" کا ڈراپ ڈاؤن: کلو، گرام، بوری، درجن، پیکٹ، لیٹر۔ مقدار میں 0.5 لکھ کر کلو چنیں تو "آدھا کلو" بنتا ہے۔
- ناپ بل کی شیٹ، بل کی تصویر، اسٹیٹمنٹ PDF/Excel میں نظر آتی ہے۔ کل رقم پہلے کی طرح مقدار × ریٹ ہے؛ ریٹ اسی ناپ کا لکھیں۔
- پہلے Supabase کے SQL Editor میں supabase/schema.sql کی ایک لائن (unit والی) چلانی ہے۔
- آواز والا فیچر فی الحال شامل نہیں۔ CSV کی double-BOM غلطی ٹھیک ہے۔

## v8 — مال کی فہرست
- مال کے خانے کے ساتھ ▾ بٹن: دبانے پر اردو میں راشن کی فہرست (اناج، دالیں، روزمرہ، مصالحے، سبزی، گیس، چارہ)۔ چننے پر نام، اردو نام اور پچھلا ریٹ خود بھر جاتا ہے۔ اپنا نام لکھنا بھی ممکن ہے۔
- Supabase میں کوئی SQL نہیں۔

## v9 — بیک اپ کی یاد دہانی
- ایپ استعمال کرتے 7 دن ہو جائیں اور JSON بیک اپ نہ لیا ہو (یا آخری بیک اپ 7 دن پرانا ہو) تو ڈیش بورڈ پر پیلا پیغام آتا ہے؛ دبانے سے Settings کھلتی ہے۔ بیک اپ لیتے ہی پیغام ختم۔
- Supabase میں کوئی SQL نہیں۔ (بیک اپ سے واپسی کا ٹول الگ فائل ہے، اس فولڈر میں نہیں۔)
