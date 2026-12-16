# Academy সার্ভারে ডেপ্লয় করার গাইড (মালিকের জন্য)

এই গাইডে আপনি এক এক করে ১১টি ধাপ করবেন। প্রতিটি ধাপের শেষে "✅ কীভাবে বুঝবেন" লাইন আছে। সেটা না মিললে পরের ধাপে যাবেন না। Claude-কে জানান।

কোড, কমান্ড আর ফাইলের নাম ইংরেজিতেই থাকবে। যা পেস্ট করতে বলা হয়েছে, ঠিক সেটাই পেস্ট করবেন।

**যা লাগবে:** Cloudflare লগইন, GitHub লগইন (রিপো `suhanr/academy`), হোস্টিং কোম্পানির ওয়েব টার্মিনাল (root হিসেবে), একটি ইমেইল ঠিকানা (অ্যাডমিন অ্যাকাউন্টের জন্য)। ইমেইল পাঠানোর সার্ভিস এখন লাগবে না।

**সময়:** প্রায় ১ থেকে ২ ঘণ্টা। প্রথম ডেপ্লয়ে বিল্ড হতে ১০ থেকে ২০ মিনিট লাগে।

**সার্ভারের তথ্য:** ঠিকানা `academy.suhanurrahman.com`, সার্ভারের IP `200.234.46.56`। এই সার্ভারে আরও সাইট চলে (`banglachoti24.com`, `dietexa.digital`)। আমরা শুধু নতুন জিনিস যোগ করি। পুরোনো কিছু বদলাই না।

**কোনো গোপন তথ্য (পাসওয়ার্ড, টোকেন, প্রাইভেট কী) চ্যাটে বা কোডে লিখবেন না।** সবগুলো শুধু GitHub-এর Secrets-এ বসবে।

---

## ধাপ 1: Cloudflare-এ `academy` রেকর্ড দেখে নিন

1. https://dash.cloudflare.com খুলুন এবং `suhanurrahman.com` ডোমেইন বেছে নিন।
2. বাঁ দিকে **DNS** → **Records** এ যান।
3. `academy` নামের লাইনটা খুঁজুন। এরকম হতে হবে:
   - Type: `A`
   - Name: `academy`
   - Content: `200.234.46.56`
   - Proxy status: **DNS only** (ধূসর মেঘ)। কমলা থাকলে ধূসর করে **Save** চাপুন।
4. এখন **SSL/TLS** সেটিং বদলাবেন না। `Full (strict)` ধাপ 4-এর শেষে বসবে।

**ধূসর মেঘ শুধু ধাপ 4-এর সার্টিফিকেট নেওয়ার জন্য।** সার্টিফিকেট পাওয়ার পর ধাপ 4-এ আবার কমলা মেঘ চালু করবেন। তার আগে সাইটে ঢোকার চেষ্টা করবেন না। আমাদের সার্ভার শুধু Cloudflare-এর ঠিকানা থেকে আসা সংযোগ নেয়।

✅ কীভাবে বুঝবেন: রেকর্ডে `200.234.46.56` আর ধূসর মেঘ (DNS only) দেখা যাচ্ছে।

---

## ধাপ 2: ইমেইল পরে চালু করব (এখন কিছু করার নেই)

সাইট এখনো তৈরির অবস্থায়। তাই এখন ইমেইল সেটআপ করছি না। Brevo, SPF, DKIM, `SMTP_URL`, `MAIL_FROM` কিছুই এখন লাগবে না। এই ধাপে আপনার কিছু করার নেই। শুধু নিচেরটুকু জেনে রাখুন।

**ইমেইল বন্ধ থাকলে কী হবে:**

- ছাত্ররা নতুন অ্যাকাউন্ট খুলতে পারবে না। (নিবন্ধনে ইমেইল যাচাই লাগে।) চেষ্টা করলে "ইমেইল সেবা এখন চালু নেই" লেখা দেখাবে। কোনো অর্ধেক অ্যাকাউন্ট থেকে যাবে না।
- পাসওয়ার্ড ভুলে গেলে রিসেট করা যাবে না। (রিসেটেও ইমেইল লাগে।) পাতায় সাধারণ বার্তাই আসবে, কিন্তু কোনো ইমেইল যাবে না।
- অ্যাডমিন লগইন ঠিক কাজ করবে। ধাপ 7-এ `create-admin` দিয়ে যে অ্যাডমিন বানাবেন, সে আগে থেকেই যাচাই করা। সে লগইন করে অ্যাডমিন পোর্টাল ব্যবহার করতে পারবে।
- সাইটের বাকি সব (কোর্স দেখা, অ্যাডমিন কাজ) আগের মতোই চলবে।

**পরে ইমেইল চালু করতে (যখন আপনি বলবেন):**

1. Claude আপনাকে Brevo আর DNS-এর ধাপ দেবে। শেষে আপনি একটি `SMTP_URL` (যেমন `smtp://LOGIN:KEY@smtp-relay.brevo.com:587`) আর `MAIL_FROM` (`Academy <no-reply@academy.suhanurrahman.com>`) পাবেন।
2. Settings → **Environments** → `production` → **Add environment secret** দিয়ে `SMTP_URL` আর `MAIL_FROM` যোগ করুন।
3. **Actions** → **Ops** → **Run workflow**: `main` বেছে `action` = `provision` চালান। এটা সার্ভারের `.env` নতুন করে লেখে (`MAIL_TRANSPORT=smtp`)।
4. অ্যাপ `.env` পড়ে শুধু নতুন করে চালু হওয়ার সময়। তাই এবার একই সংস্করণ আবার চালু করুন: **Ops** → `status` চালিয়ে `current image` এর শেষের কমিট কোড (SHA) দেখুন। তারপর **Ops** → `action` = `rollback`, `tag` = ওই কোড দিয়ে চালান। (নাম rollback, কিন্তু একই সংস্করণ দিলে শুধু অ্যাপ নতুন সেটিং নিয়ে আবার চালু হয়।) অথবা পরের যেকোনো নতুন `Deploy` এটা নিজেই করে দেবে।
5. পরীক্ষা: https://academy.suhanurrahman.com/register এ নতুন অ্যাকাউন্ট খুলে দেখুন ইমেইল আসে কিনা।

আবার বন্ধ করতে চাইলে secrets দুটো মুছে `provision` চালান, তারপর উপরের ৪ নম্বর কাজ করুন।

✅ কীভাবে বুঝবেন: এই ধাপে কিছু করার নেই। ধাপ 6-এ provision-এর লগে `mail: DISABLED` দেখালে বুঝবেন ইমেইল বন্ধ আছে, আর সেটাই এখন ঠিক।

---

## ধাপ 3: GitHub টোকেন আর `production` পরিবেশের Secrets

### ৩.১ রেজিস্ট্রি টোকেন (শুধু পড়ার অনুমতি)

সার্ভার GitHub-এর `ghcr.io` থেকে অ্যাপের ইমেজ নামাবে। তার জন্য একটি টোকেন লাগে।

1. GitHub-এ ডান উপরে ছবিতে চাপুন → **Settings** → একদম নিচে **Developer settings** → **Personal access tokens** → **Tokens (classic)** → **Generate new token (classic)**।
2. Note: `academy-ghcr-read`। Expiration: ১ বছর। (মেয়াদ শেষ হলে নতুন বানিয়ে ধাপ ৩.৩ আর ধাপ 6 আবার করতে হবে।)
3. শুধু **`read:packages`** টিক দিন। আর কিছু না।
4. **Generate token** চাপুন এবং টোকেনটা কপি করুন। এটা একবারই দেখাবে।

### ৩.২ `production` পরিবেশ বানান

1. GitHub-এ `suhanr/academy` রিপো খুলুন → **Settings** → **Environments** → **New environment**।
2. নাম লিখুন: `production` → **Configure environment**।
3. **Deployment branches and tags** এ **Selected branches and tags** বেছে **Add deployment branch or tag rule** চাপুন। নাম দিন `main` → **Add rule**। এতে `production` এর secrets শুধু `main` শাখা ব্যবহার করতে পারবে।

### ৩.৩ Secrets যোগ করুন

একই পাতার **Environment secrets** অংশে **Add environment secret** চাপুন। পাঁচটা secret লাগবে (Repository secrets নয়, Environment secrets)। ইমেইলের `SMTP_URL` আর `MAIL_FROM` এখন লাগবে না (ধাপ 2 দেখুন):

| Name | Value |
|---|---|
| `SSH_HOST` | `200.234.46.56` |
| `SSH_PRIVATE_KEY` | ধাপ 4 থেকে পাবেন (এখন বাদ দিন) |
| `SSH_KNOWN_HOSTS` | ধাপ 4 থেকে পাবেন (এখন বাদ দিন) |
| `GHCR_USER` | `suhanr` |
| `GHCR_TOKEN` | ধাপ ৩.১ এর টোকেন |

এখন `SSH_HOST`, `GHCR_USER`, `GHCR_TOKEN` যোগ করুন। বাকি দুটো ধাপ 4-এর পরে।

প্রতিটি মান এক লাইনে হবে। শুরুতে বা শেষে ফাঁকা জায়গা রাখবেন না।

✅ কীভাবে বুঝবেন: `production` পরিবেশে ৩টি secret-এর নাম দেখা যাচ্ছে (মান দেখা যায় না, সেটাই ঠিক), আর Deployment branches এ `main` লেখা আছে।

---

## ধাপ 4: সার্ভারে `bootstrap-root.sh` চালান আর কী কপি করুন

এই ধাপে সার্ভারে `academy` নামে একটি আলাদা ইউজার, তার Docker, নতুন nginx সাইট ও সার্টিফিকেট বসে। আগের কোনো কিছু মুছে না বা বদলায় না। আবার চালানো নিরাপদ, কিন্তু শুধু দরকার হলে চালাবেন (যেমন কোনো ধাপে ব্যর্থ হলে, বা কী বদলাতে)।

1. Claude আপনাকে `deploy/bootstrap-root.sh` ফাইলের পুরো লেখা আর তার `sha256sum` মান চ্যাটে দেবে।
2. হোস্টিং কোম্পানির ওয়েব টার্মিনাল খুলুন (root হিসেবে)।
3. এটা লিখে Enter চাপুন:

   ```
   cat > /root/academy-bootstrap.sh <<'ACADEMY_BOOTSTRAP_EOF'
   ```

4. এবার Claude-এর দেওয়া পুরো ফাইলের লেখা পেস্ট করুন। তারপর নতুন লাইনে এটা লিখে Enter চাপুন:

   ```
   ACADEMY_BOOTSTRAP_EOF
   ```

5. পেস্ট ঠিক হয়েছে কিনা মিলিয়ে নিন:

   ```
   sha256sum /root/academy-bootstrap.sh
   ```

   যে সংখ্যা-অক্ষরের লম্বা লেখা আসবে, সেটা Claude-এর দেওয়া মানের সঙ্গে অক্ষরে অক্ষরে এক হতে হবে। এক না হলে চালাবেন না। টার্মিনালে পেস্ট করলে অনেক সময় অক্ষর নষ্ট হয়। আবার পেস্ট করে মেলান।
6. আগে মহড়া চালান। এটা কিছু বদলায় না:

   ```
   bash /root/academy-bootstrap.sh --dry-run
   ```

   শেষে `DRY RUN: nothing was changed.` দেখাবে। কোনো লাইনে `ERROR` বা `abort` এলে থামুন এবং Claude-কে পুরো লেখা দেখান।
7. এবার আসল চালান। ইমেইল দিলে সার্টিফিকেট নবায়নের নোটিশ পাবেন (ঐচ্ছিক):

   ```
   ACADEMY_CERT_EMAIL=আপনার-ইমেইল bash /root/academy-bootstrap.sh
   ```

   (`আপনার-ইমেইল` এর জায়গায় আসল ঠিকানা লিখুন। না চাইলে শুধু `bash /root/academy-bootstrap.sh` চালান।)
8. শেষে স্ক্রিনে তিনটি জিনিস ছাপা হবে। এগুলো GitHub-এ Settings → Environments → `production` → secret-এ বসান (ধাপ ৩.২ এর পাতায় একই জায়গা):
   - `SSH_KNOWN_HOSTS`: "GitHub secret SSH_KNOWN_HOSTS" লেখার নিচের একটি লাইন (`200.234.46.56 ssh-ed25519 AAAA...`)। এক লাইনে, হুবহু কপি করুন।
   - `SSH_HOST`: ধাপ 3-এ বসানো আছে। মান `200.234.46.56` কিনা মিলিয়ে নিন।
   - `SSH_PRIVATE_KEY`: ড্যাশ (`-----`) দিয়ে ঘেরা প্রথম লাইন (যেখানে OPENSSH PRIVATE KEY লেখা) থেকে ড্যাশ দিয়ে ঘেরা শেষ লাইন পর্যন্ত সব লাইন, দুটো লাইনসহ। `====` দিয়ে শুরু হওয়া লাইনগুলো নেবেন না।
9. কপি করার পর টার্মিনালে `clear` লিখুন। এই প্রাইভেট কী আর কোথাও রাখবেন না, চ্যাটেও দেবেন না। সার্ভারেও এটা থাকে না। হারালে `bash /root/academy-bootstrap.sh --rotate-key` চালালে নতুন কী পাবেন।

10. **সার্টিফিকেট পাওয়ার পর** Cloudflare-এ ফিরুন। এই ক্রমে করুন:
    1. **DNS** → **Records** → `academy` লাইনে মেঘ আবার কমলা (**Proxied**) করে **Save** চাপুন।
    2. তারপর **SSL/TLS** → **Overview** → **Full (strict)** বেছে নিন।

    আগে কমলা মেঘ, পরে `Full (strict)`। উল্টো করবেন না।
11. নবায়ন ঠিক চলবে কিনা পরীক্ষা করুন। কমলা মেঘ চালু রেখে root টার্মিনালে চালান:

    ```
    certbot renew --cert-name academy.suhanurrahman.com --dry-run
    ```

    শেষে `all simulated renewals succeeded` দেখাবে। ব্যর্থ হলে Cloudflare-এ Security → WAF → Custom rules-এ একটি নিয়ম বানান: URI Path starts with `/.well-known/acme-challenge/`, Action **Skip**। Bot Fight Mode এই পথ আটকালে এটা লাগে। তাতেও না হলে Claude-কে জানান।

**সার্টিফিকেট না পেলে (স্ক্রিনে `certbot` ব্যর্থ লেখা):**

- `academy` রেকর্ডের মেঘ ধূসর (DNS only) আছে কিনা দেখুন।
- সার্ভারের পোর্ট 80 বাইরে থেকে খোলা কিনা দেখুন।
- তারপর আবার `bash /root/academy-bootstrap.sh` চালান। আবার চালানো নিরাপদ। কিছু ভেঙে না, আর আগের কাজ আবার করে না। অনেকবার ব্যর্থ হলে এক ঘণ্টা অপেক্ষা করুন।

✅ কীভাবে বুঝবেন: শেষে "Next steps for the owner" দেখা গেছে এবং `production` পরিবেশে এখন ৫টি secret আছে। Cloudflare-এ `academy` রেকর্ড কমলা মেঘ (Proxied), আর SSL/TLS পাতায় `Full (strict)`। `certbot renew ... --dry-run` সফল। ব্রাউজারে https://academy.suhanurrahman.com খুললে `502` ধরনের পাতা আসতে পারে। অ্যাপ এখনো চালু হয়নি, তাই এটা ঠিক। সার্টিফিকেটের সতর্কবার্তা আসলে ধাপ 1 আবার দেখুন।

---

## ধাপ 5: `main`-এ merge করুন

1. Claude যে কাজের শাখা (pull request) বানিয়েছে, GitHub-এ সেই **Pull request** খুলুন।
2. নিচে checks দেখুন। সব check সবুজ না হওয়া পর্যন্ত অপেক্ষা করুন। লাল বা চলমান থাকলে merge করবেন না।
3. **Merge pull request** → **Confirm merge** চাপুন।
4. **merge করেই সঙ্গে সঙ্গে ধাপ 6-এ যান।** দেরি করবেন না।

কেন এই ক্রম: `Ops` তালিকায় `ops.yml` দেখা যায় না, যতক্ষণ না সেটা ডিফল্ট শাখা `main`-এ আসে। তাই merge-এর আগে provision চালানো যায় না। merge করলে `Deploy` নিজে থেকে শুরু হয়। এতে `ci` (পরীক্ষা, এটাই main-এর CI, রানে `Deploy / ci` নামে দেখায়), `build` (ইমেজ বানানো), `deploy` (সার্ভারে পাঠানো) আছে। প্রথম দুটোয় ১০ থেকে ২০ মিনিট লাগে। এর মধ্যে provision শেষ হলে প্রথম `deploy` সফল হবে।

✅ কীভাবে বুঝবেন: PR merged দেখাচ্ছে, আর **Actions** → **Deploy**-এ নতুন রান চলছে।

---

## ধাপ 6: `Ops` → `provision` চালান আর `Deploy` দেখুন

এটা সার্ভারে `academy` ইউজারের Docker চালু করে আর আপনার secrets দিয়ে কনফিগ (`.env`) লেখে। `SMTP_URL` না থাকলে লগে `mail: DISABLED` লেখা আসে। এটা ঠিক আছে। অ্যাপ `.env` পড়ে পরের ডেপ্লয়ের সময়। provision নিজে অ্যাপ বদলায় না।

1. GitHub-এ রিপো → **Actions** → বাঁ দিকে **Ops** → **Run workflow**।
2. **Use workflow from:** `main` বেছে নিন। (`Ops` শুধু `main` থেকে চলে।)
3. `action` এ `provision` বেছে **Run workflow** চাপুন। বাকি ঘর ফাঁকা রাখুন।
4. চলা লাইনে চাপুন এবং শেষ পর্যন্ত দেখুন।
5. তারপর **Actions** → **Deploy** দেখুন। সব ধাপ সবুজ হতে হবে।

**প্রথম `Deploy` ফেল হলে:** provision শেষ হওয়ার আগে `deploy` ধাপ সার্ভারে পৌঁছালে লগে `.env is missing (run provision first)` আসে। এটা নিরাপদ। কিছু বদলায়নি (`RESULT: not-changed`)। provision সবুজ হওয়ার পর ফেল হওয়া Deploy রানে **Re-run failed jobs** চাপুন। **Re-run all jobs** চাপবেন না। তাতে সব পরীক্ষা আর বিল্ড আবার চলে।

**Deploy ফেল হলে আরেকটা কারণ:** `ci`-র `security` কাজ (Trivy, npm audit, gitleaks) নতুন HIGH ঝুঁকি পেলে ডেপ্লয় আটকে দিতে পারে। এটা সাইট নষ্ট করে না। Claude-কে লগ দেখান। আর Docker Hub কখনো বেশি অনুরোধে আটকায়, তখন CI-র কোনো পরীক্ষা এলোমেলো ফেল হতে পারে। একবার **Re-run failed jobs** দিন।

`Ops` দিয়ে rollback করতে CI লাগে না। CI লাল থাকলেও `Ops` → `rollback` চলে।

✅ কীভাবে বুঝবেন: provision রান সবুজ, লগের শেষে `provision: done`। `Deploy` রানের সব ধাপ সবুজ, লগে `Deployed ghcr.io/suhanr/academy:...` আছে, আর ব্রাউজারে https://academy.suhanurrahman.com/api/health খুললে `{"status":"ok"}` আসে। `status` চালালে (action = `status`) সার্ভারের হাল দেখতে পাবেন।

---

## ধাপ 7: প্রথম অ্যাডমিন বানান (`Ops` → `create-admin`)

পাসওয়ার্ড workflow-এর ঘরে লেখা যাবে না (ওখানে সবাই দেখতে পায়)। তাই একটি অস্থায়ী secret-এ রাখবেন।

1. Settings → **Environments** → `production` → **Add environment secret**।
   - Name: `ADMIN_PASSWORD`
   - Value: আপনার পছন্দের পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর, এক লাইনে)।
2. **Actions** → **Ops** → **Run workflow**: Use workflow from `main`, `action` = `create-admin`, `admin_name` = আপনার নাম, `admin_email` = আপনার ইমেইল। **Run workflow** চাপুন।
3. ইমেইল এখন বন্ধ, তবু এই অ্যাডমিন সরাসরি লগইন করতে পারবে (আগে থেকেই যাচাই করা)।
4. রান শেষ হলে **সঙ্গে সঙ্গে** `ADMIN_PASSWORD` secret মুছে দিন (Settings → Environments → `production` → secret-এর পাশে ডাস্টবিন)।

✅ কীভাবে বুঝবেন: লগে `Admin ready: <আপনার ইমেইল>` দেখা যাচ্ছে। https://academy.suhanurrahman.com/login এ ওই ইমেইল-পাসওয়ার্ডে ঢুকতে পারছেন, আর secret তালিকায় `ADMIN_PASSWORD` নেই।

---

## ধাপ 8: রিপোর ডিফল্ট শাখা `main` করুন

1. রিপো → **Settings** → **General** (বা **Branches**) → **Default branch**।
2. পাশের তীর/বদল বোতামে চাপুন, `main` বেছে **Update** চাপুন, তারপর নিশ্চিত করুন।

✅ কীভাবে বুঝবেন: রিপোর প্রথম পাতায় শাখার নাম `main` দেখাচ্ছে।

---

## ধাপ 9: বিনামূল্যের আপটাইম মনিটর

সাইট বন্ধ হলে ইমেইলে জানতে একটি ফ্রি মনিটর বসান। উদাহরণ UptimeRobot:

1. https://uptimerobot.com এ ফ্রি অ্যাকাউন্ট খুলুন।
2. **Add New Monitor** → Monitor Type: **HTTP(s)**।
3. Friendly Name: `Academy`। URL: `https://academy.suhanurrahman.com/api/health`। Interval: ৫ মিনিট।
4. Alert contact এ আপনার ইমেইল দিন। **Create Monitor** চাপুন।

`/api/health` সাইট ঠিক থাকলে `200` দেয়। ডাটাবেস বা অ্যাপে সমস্যা থাকলে `503` দেয়।

✅ কীভাবে বুঝবেন: মনিটরের পাশে সবুজ **Up** দেখাচ্ছে। (পরে Cloudflare-এর Bot Fight Mode চালু করার পর যদি মনিটর ভুল করে Down দেখায়, Claude-কে বলুন।)

---

## ধাপ 10: নিরাপত্তা সেটিংস (আপনি নিজে চালু করবেন)

### Cloudflare

`suhanurrahman.com` → বাঁ দিকের মেনুতে:

1. **SSL/TLS** → **Edge Certificates** → **Always Use HTTPS** চালু। **Minimum TLS Version** = `TLS 1.2`।
2. **Security** → **WAF** → **Managed rules**: Cloudflare Managed Ruleset চালু (**Deploy**)। প্ল্যান অনুযায়ী যেটা পাওয়া যায় সেটা।
3. **Security** → **Bots** (বা Settings): **Bot Fight Mode** চালু।
4. **Security** → **WAF** → **Rate limiting rules** → **Create rule** (একটি নিয়ম):
   - Name: `login-register-limit`
   - If incoming requests match: URI Path **is in** `/login` এবং `/register`
   - Same characteristics: **IP**
   - Requests: প্ল্যানে যেটুকু দেয় সেটুকু। যেমন ১০ সেকেন্ডে ১০টি।
   - Action: **Block**
5. এগুলো **বন্ধ** রাখুন। এগুলো পাতায় নিজে থেকে স্ক্রিপ্ট ঢোকায় বা বদলায়, তাতে অ্যাপের নিরাপত্তা-নিয়ম (CSP nonce) মেলে না আর পাতা ভাঙে:
   - **Speed** → **Optimization** → **Rocket Loader**: বন্ধ।
   - **Web Analytics** (auto-injection, নিজে থেকে স্ক্রিপ্ট ঢোকানো): বন্ধ।
   - **Scrape Shield** → **Email Address Obfuscation**: বন্ধ।
6. **Caching** → **Cache Rules**-এ HTML পাতায় **Cache Everything** নিয়ম বসাবেন না। পুরোনো পাতায় পুরোনো nonce থাকে, তাই পাতা কাজ করে না।

### GitHub

1. আপনার অ্যাকাউন্ট: Settings → **Password and authentication** → **Two-factor authentication** চালু।
2. রিপো: Settings → **Branches** (বা **Rules** → **Rulesets**) → `main` এর জন্য নিয়ম:
   - **Require a pull request before merging** এবং **Require status checks to pass** (`test` চেকটা বেছে নিন)।
   - **Block force pushes** চালু। শাখা মোছা বন্ধ রাখুন।
3. রিপো: Settings → **Code security** → **Secret scanning** (আর থাকলে **Push protection**) চালু। প্রাইভেট রিপোতে এটা পাওয়া নাও যেতে পারে।

### ব্যাকআপ

**ডাটাবেসের ব্যাকআপ এখনো বানানো হয়নি।** চূড়ান্ত ডেপ্লয়ের সময় আপনি চাইলে Claude এটা যোগ করবে। তার আগে সার্ভার নষ্ট হলে ডাটা ফেরানো যাবে না। এটা মাথায় রাখুন।

✅ কীভাবে বুঝবেন: Cloudflare-এ http://academy.suhanurrahman.com খুললে নিজে থেকে https-এ চলে যায়। GitHub-এ `main`-এ সরাসরি push করতে গেলে আটকায়।

---

## ধাপ 11: সার্ভার শক্ত করার পরামর্শ (ঐচ্ছিক, আমরা করিনি)

**এগুলো আমরা করিনি। এগুলো এই সার্ভারের সব সাইটকে প্রভাবিত করে। শুধু যদি চান, তবেই করবেন, আর আগে হোস্টিং কোম্পানি বা Claude-এর সঙ্গে কথা বলে নেবেন।**

- **Firewall:** শুধু ২২ (SSH), ৮০, ৪৪৩ খোলা রাখা। (৩১০০ পোর্ট আগে থেকেই বাইরে থেকে বন্ধ।)
- **`fail2ban`:** বারবার ভুল SSH পাসওয়ার্ড দিলে আইপি আটকে দেয়।
- **SSH নীতি:** পাসওয়ার্ড লগইন বন্ধ করে শুধু SSH key চালানো। root লগইন বন্ধ করা।
- **Swap:** RAM কম হলে কিছুটা swap যোগ করা।
- **বাকি রিবুট:** সার্ভার "reboot required" বললে একটা সুবিধাজনক সময়ে রিবুট করা। (সব সাইট কয়েক মিনিট বন্ধ থাকবে।)

✅ কীভাবে বুঝবেন: এই ধাপ ঐচ্ছিক। না করলেও কিছু ভাঙে না।

---

## কী ছুঁবেন না

- অন্য সাইটের nginx ফাইল, `banglachoti24.com`, `dietexa.digital`, আর সার্ভারে চলা `dietexa-app` কনটেইনার।
- Cloudflare-এর `academy` রেকর্ডের কমলা মেঘ আর SSL মোড `Full (strict)`। (ধাপ 4 শেষ হওয়ার পর থেকে এগুলো চালু থাকবে।)
- সার্ভারে `academy` ইউজারের ফোল্ডার (`/home/academy`) আর তার `.env`।
- `production` পরিবেশের secrets (নিজে থেকে মুছবেন না বা বদলাবেন না, যতক্ষণ না Claude বলে)।
- `bootstrap-root.sh` আবার চালানো নিরাপদ, কিন্তু শুধু দরকার হলে চালান (ব্যর্থতার পর, বা কী বদলাতে `--rotate-key`)। অকারণে বারবার চালাবেন না।
- নিজে সার্ভারে `docker` কমান্ড চালিয়ে কিছু মুছবেন না।

---

## কিছু ভুল হলে (সমস্যা হলে কী করবেন)

**সবচেয়ে আগে:** Actions-এ সংশ্লিষ্ট রান খুলে লাল ধাপের লগ পড়ুন। লাল বার্তার একটা শিরোনাম থাকে। না বুঝলে লগের লেখাটা Claude-কে দেখান (পাসওয়ার্ড বা কী কখনো পাঠাবেন না)।

- **`Deploy` ফেল, "rolled back":** নতুন সংস্করণ চালু হয়নি। আগের সংস্করণ আবার চলছে। সাইট চালু আছে। Claude-কে বলুন।
- **"nothing changed":** নতুন ইমেজ নামানো বা মাইগ্রেশন ব্যর্থ। সাইট যেমন ছিল তেমনই আছে।
- **"Rollback failed":** সাইট বন্ধ থাকতে পারে। `Ops` → `status`, তারপর `logs` চালান। Claude-কে জানান।
- **আগের সংস্করণে ফিরে যাওয়া (rollback):** `Ops` → **Run workflow**, `action` = `rollback`, `tag` = সেই সংস্করণের commit SHA (সম্পূর্ণ ৪০ অক্ষর, অথবা `status` তালিকায় দেখানো ছোট ৭ অক্ষর)। আগের সফল `Deploy` রানে **Re-run jobs** চাপাও একই কাজ করে (আগের সংস্করণ ফিরে আসে)।
- **লগ দেখা:** `Ops` → `action` = `logs`, `lines` = `200` (সর্বোচ্চ ১০০০)। অ্যাপের লগ সরাসরি রানের লগে আসে।
- **হাল দেখা:** `Ops` → `action` = `status`।
- **ডেটাবেস মাইগ্রেশন "P3009" বলে ফেল:** আগের একটা মাইগ্রেশন অর্ধেক ফেল করেছে। পরের ডেপ্লয় আটকে থাকবে। এটা Ops থেকে ঠিক হয় না। Claude-কে বলুন, সে ঠিক করার পথ দেখাবে।
- **Cloudflare ত্রুটি:** `521`/`522`/`523` মানে সার্ভার বা অ্যাপ সাড়া দিচ্ছে না। `525`/`526` মানে TLS সমস্যা। `Full (strict)` আর কমলা মেঘ ঠিক আছে কিনা দেখুন।
- **ডেটা ফেরানো (restore):** ব্যাকআপ এখনো নেই (ধাপ 10 দেখুন)। তাই ফেরানোর কিছু নেই।
- **ডেপ্লয় কী চুরি গেছে সন্দেহ হলে:** `production` এর `SSH_PRIVATE_KEY` secret মুছে দিন এবং এখনই Claude-কে জানান। শুধু কী বদলালে যথেষ্ট নয়, কারণ চোর `academy` ইউজারের স্ক্রিপ্ট বদলে রাখতে পারে। তাই `academy` ইউজার সার্ভারে নতুন করে বানাতে হবে (Claude ধাপে ধাপে বলবে)।
- **নিজে সার্ভারে দেখতে চাইলে** (root টার্মিনাল থেকে, শুধু Claude বললে):

  ```
  su -s /bin/bash - academy
  ```

  এটা `academy` ইউজারের শেল দেয়। বের হতে `exit`।

আরও কারিগরি তথ্য আছে `docs/ops-runbook.md`-তে (Claude আর অপারেটরের জন্য, ইংরেজিতে)।
