# S.mart — নতুন Complete Website + Admin Dashboard

এই ZIP-টি আগের Admin package-এর replacement। এতে Storefront, Admin Dashboard, Supabase SQL, product photos এবং setup guide একসঙ্গে আছে। সব JavaScript ও SQL একই `is_smart_admin()` function ব্যবহার করে।

## এই ZIP-এ কী ঠিক করা হয়েছে

1. Admin Login এখন `admin_users` টেবিল সরাসরি পড়বে না; SQL-এ থাকা `public.is_smart_admin()` RPC ব্যবহার করবে। ফলে আগের Frontend/SQL mismatch দূর হয়েছে।
2. Admin Login allowlist error হলে পেজে **সেই Login session-এর আসল UID** এবং সেই UID যোগ করার SQL দেখাবে। Error বার্তাটি আর অন্ধভাবে একই কথা দেখাবে না।
3. Website Content-এর Admin ফর্মে Save করা Hero, Store Notice, Founder, Schedule, Authenticity text এবং WhatsApp contact public website-এ পড়া হবে।
4. Public order form-এ payment নেওয়া হয় না; এটি শুধু Pending order request সংরক্ষণ করে।
5. Product image upload, add/edit/delete, hide/show, order status এবং product list একই Supabase schema ব্যবহার করে।

## এই ZIP-এর Supabase Config

তুমি এই কথোপকথনে যে Supabase Project URL ও `sb_publishable_...` Publishable Key দিয়েছিলে, সেগুলো `supabase-config.js`-এ আগে থেকেই বসানো আছে। এই ZIP-টি **তোমার বর্তমান Supabase Project**-এর জন্য তৈরি।

- একই Project ব্যবহার করলে `supabase-config.js` আর পরিবর্তন করবে না।
- অন্য Supabase Project নিলে তার Project URL ও Publishable key দিয়ে ওই ফাইল আপডেট করতে হবে।
- `sb_secret_...`, `service_role`, Database password বা Admin password কখনো Website/GitHub-এ বসাবে না। Publishable key-ই শুধু browser-এ ব্যবহারের জন্য।

## একদম শুরু থেকে সেটআপ

### ধাপ 1 — ZIP Extract করো

1. ZIP ডাউনলোড করে Windows-এ Right click → **Extract All** করো।
2. Extract করা ফোল্ডারের ভেতরে `index.html`, `admin.html`, `admin.js`, `supabase-config.js`, `supabase-schema.sql` এবং `assets` ফোল্ডার দেখতে পাবে।
3. GitHub-এ ZIP ফাইল নিজে Upload করবে না। ZIP-এর **ভেতরের সব ফাইল ও `assets` ফোল্ডার** Upload করবে।

### ধাপ 2 — সঠিক GitHub Repository-তে Upload করো

এই প্যাকেজটি তোমার নতুন website-এর জন্য:

`https://github.com/tulisarkarsarkar00-eng/S.mart.e-comerce.com`

1. Repository খুলে root/main page-এ যাও।
2. Extract করা ZIP-এর **ভেতরের সব ফাইল** repository root-এ Upload করো।
3. একই নামের ফাইল থাকলে নতুন ফাইল দিয়ে Replace করো। `assets/` ফোল্ডারটিও Upload করতে হবে।
4. Commit changes করো।
5. GitHub Pages deploy হওয়ার পর website খুলে দেখো:
   `https://tulisarkarsarkar00-eng.github.io/S.mart.e-comerce.com/`

`index.html` এবং `admin.html` repository root-এ থাকতে হবে; কোনো অতিরিক্ত parent folder-এর ভেতরে নয়।

### ধাপ 3 — Supabase Database Schema চালাও

তোমার আগের Supabase Project-ই খোলো; নতুন Project বানানোর দরকার নেই। Supabase → **SQL Editor**:

1. **New query** চাপো।
2. ZIP-এর `supabase-schema.sql` ফাইলের সম্পূর্ণ কোড Paste করো।
3. **Run** চাপো।
4. `Success. No rows returned` দেখা গেলে এটি স্বাভাবিক।

এই Schema পুরোনো S.mart schema-র একই টেবিল ও policy-গুলোকে update/recreate করে। এটি তোমার Supabase Auth users বা `admin_users` row মুছে না।

### ধাপ 4 — Starter Products যোগ করো

1. SQL Editor-এ আরেকটি **New query** খোলো।
2. `supabase-seed-products.sql`-এর সব কোড Paste করো।
3. **Run** চাপো।

এটি 12টি active catalogue item এবং একটি hidden Handmade Pokémon Binder draft যোগ করবে। একই seed আবার চালালে একই slug-এর product-গুলো update হবে; তাই product-এ নিজে পরিবর্তন করার পর seed আবার চালালে seed-এর default তথ্য ফিরে আসতে পারে।

### ধাপ 5 — আগের Admin Auth User ব্যবহার করো

তোমার Supabase **Authentication → Users**-এ আগে যে Admin Email account তৈরি করেছিলে, সেটিই ব্যবহার করবে। একই Supabase Project হলে নতুন Auth account বানানোর প্রয়োজন নেই।

- Admin Login-এ UID দিতে হয় না। Email ও Auth Password দিতে হয়।
- UID শুধু Admin allowlist-এ user-কে অনুমতি দিতে SQL Editor-এ ব্যবহৃত হয়।
- আগে যদি UID check-এ `true` পেয়ে থাকো এবং সেটি একই Admin account ও একই Supabase Project হয়, তাহলে আবার UID যোগ করার দরকার নেই।

যদি নতুন Admin account তৈরি করে থাকো, Authentication → Users থেকে তার UID কপি করে `supabase-add-admin-template.sql`-এর placeholder বদলে SQL Editor-এ চালাও।

### ধাপ 6 — Admin Login পরীক্ষা করো

Admin page:

`https://tulisarkarsarkar00-eng.github.io/S.mart.e-comerce.com/admin.html`

এখানে Supabase Authentication-এর Email ও Password দিয়ে Sign In করো।

- Login successful হলে Dashboard খুলবে।
- Allowlist error এলে পেজ নিজেই বর্তমান signed-in account-এর UID ও SQL দেখাবে। Project host-ও Login page-এ দেখাবে। Supabase Dashboard-এ একই Project খোলা আছে কি না মিলিয়ে নাও, তারপর ওই SQL চালাও।
- `is_smart_admin` function missing/schema-cache error এলে একই Project-এর SQL Editor-এ `supabase-schema.sql` আবার চালাও, তারপর hard refresh করো (`Ctrl + Shift + R`)।

## Dashboard-এ কী কী আছে

- **Overview:** visible product, pending request এবং total request count.
- **Products:** add/edit/delete, image upload, price/category/description/authenticity note পরিবর্তন, hide/show.
- **Orders:** order request দেখা এবং Pending / Confirmed / Completed / Cancelled status পরিবর্তন.
- **Website content:** hero headline/subtitle, founder, WhatsApp contact (optional), store notice, schedule ও authenticity text পরিবর্তন. Save করার পর public page refresh করলে updated text দেখা যাবে.

## গুরুত্বপূর্ণ নিরাপত্তা ও সীমাবদ্ধতা

- এই ZIP-এ শুধু public Publishable key আছে; কোনো Secret key বা password নেই।
- Public order form শুধু order request নেয়; payment, delivery confirmation বা stock management স্বয়ংক্রিয়ভাবে করে না।
- Public form-এ name, optional class, optional contact, product এবং quantity নেওয়া হয়। Student ID, gender, payment data বা home address চাওয়া হয় না।
- Website public করার আগে একজন parent/guardian-এর সাহায্যে Supabase account, order form, school rules এবং privacy policy দেখে নিও। Public order form-এর জন্য production launch-এর আগে CAPTCHA/rate limiting যোগ করা ভালো।
- Pokémon এবং সংশ্লিষ্ট নাম/চিহ্ন তাদের মালিকের trademark। S.mart স্বাধীন catalogue; এটি The Pokémon Company-এর সঙ্গে affiliated বা endorsed নয়।
