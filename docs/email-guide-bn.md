# ফ্রিতে academy@suhanurrahman.com ইমেইল

দুটো আলাদা কাজ, দুটোই ফ্রি:

| কাজ | কে করে | ফ্রি সীমা |
|---|---|---|
| সাইট থেকে শিক্ষার্থীকে ইমেইল পাঠানো | Resend | দিনে ১০০টা, মাসে ৩,০০০টা ([দাম](https://resend.com/pricing)) |
| ওই ঠিকানায় আসা ইমেইল আপনার Gmail এ পাওয়া | Cloudflare Email Routing | আসার কোনো সীমা নেই ([তথ্য](https://developers.cloudflare.com/email-service/platform/pricing/)) |

সাইট দিনে ৯০টার বেশি নোটিশ পাঠায় না, বাকিগুলো পরের দিন যায়। পাসওয়ার্ডের মতো জরুরি ইমেইলের জন্য বাকি ১০টা রাখা থাকে।

> API key কাউকে দেবেন না, চ্যাটেও লিখবেন না। শুধু নিচে বলা জায়গায় বসাবেন।

## ধাপ ১: ইমেইল আপনার Gmail এ আনা (Cloudflare)

**আগে একটা জিনিস দেখে নিন।** Cloudflare এ `suhanurrahman.com` খুলে **DNS → Records** এ যান। `suhanurrahman.com` নামে কোনো **MX** রেকর্ড থাকলে এই ডোমেইনে আগে থেকেই অন্য কোনো ইমেইল চলছে। তখন এই ধাপ করবেন না, আগে আমাকে জানান। আগেরটা বন্ধ হয়ে যেতে পারে।

MX রেকর্ড না থাকলে:

1. Cloudflare এর বাঁ দিকের মেনুতে **Compute → Email Service → Email Routing** খুলুন।
2. **Onboard Domain** চেপে `suhanurrahman.com` বাছুন। যে DNS রেকর্ডগুলো দেখাবে, সেগুলো যোগ করতে দিন।
3. **Destination Addresses** এ নিজের Gmail ঠিকানা দিন। Gmail এ একটা মেইল আসবে, সেটার লিংকে চাপ দিয়ে নিশ্চিত করুন।
4. **Routing Rules → Create routing rule**: ঠিকানায় `academy`, কাজ **Send to an email**, আর নিজের Gmail বাছুন।
5. পরীক্ষা: অন্য কোনো ইমেইল থেকে `academy@suhanurrahman.com` এ কিছু পাঠান। এক দুই মিনিটে Gmail এ আসবে। যে Gmail এ আসার কথা, সেটা থেকেই পাঠালে Gmail অনেক সময় দেখায় না, তাই অন্যটা থেকে পাঠান।

মেনুর নাম বদলে গেলে [Cloudflare এর নিজের পাতা](https://developers.cloudflare.com/email-service/get-started/route-emails/) দেখুন।

## ধাপ ২: সাইট থেকে ইমেইল পাঠানো (Resend)

1. [resend.com](https://resend.com) এ ফ্রি অ্যাকাউন্ট খুলুন।
2. **Domains → Add Domain** এ `suhanurrahman.com` দিন।
3. **Sign in to Cloudflare** চাপুন। সে নিজেই তিনটা DNS রেকর্ড বসিয়ে দেবে ([কোনগুলো](https://resend.com/docs/knowledge-base/cloudflare))। এগুলো `send` আর `resend._domainkey` নামে বসে, তাই ধাপ ১ এর সাথে ঝামেলা হয় না।
4. **Enable Receiving** চালু করবেন না। ইমেইল আসার কাজটা Cloudflare করছে।
5. ডোমেইনের পাশে **Verified** আসা পর্যন্ত অপেক্ষা করুন।
6. **API Keys → Create API Key**: নাম `academy`, অনুমতি **Sending access**, ডোমেইন `suhanurrahman.com`। key টা `re_` দিয়ে শুরু হবে আর একবারই দেখাবে। পাতাটা খোলা রাখুন।

## ধাপ ৩: সাইটকে জানানো (GitHub)

1. GitHub এ এই রিপোর **Settings → Environments → production** খুলুন।
2. **Add environment secret** দিয়ে দুটো যোগ করুন:

   | নাম | মান |
   |---|---|
   | `SMTP_URL` | `smtps://resend:এখানে-API-key@smtp.resend.com:465` |
   | `MAIL_FROM` | `AI Academy <academy@suhanurrahman.com>` |

3. **Actions → Ops → Run workflow**: `main` রেখে `action` এ `provision` চালান।
4. তারপর অ্যাপটা একবার নতুন করে চালু হতে হয়। পরের যেকোনো ডেপ্লয়ে এটা নিজেই হয়। তাড়া থাকলে **Ops** এ `status` চালিয়ে `current image` এর শেষের কোডটা নিন, তারপর `action` এ `rollback` আর `tag` এ ওই কোড দিয়ে চালান। সংস্করণ একই থাকে, শুধু নতুন সেটিং পড়ে।

## ধাপ ৪: পরীক্ষা

1. সাইটে **পাসওয়ার্ড ভুলে গেছেন?** চেপে নিজের অ্যাডমিন ইমেইল দিন। মেইল আসা চাই।
2. অ্যাডমিন প্যানেলে **নোটিশ** পাতায় একটা নোটিশ দিন। নোটিশের নিচে লেখা থাকবে কতজনের কাছে ইমেইল গেছে।
3. মেইল Spam এ গেলে **Not spam** চাপুন। নতুন ঠিকানায় প্রথম কয়েক দিন এমন হতে পারে।

## ধাপ ৫ (চাইলে): Gmail থেকেই academy@ নামে উত্তর দেওয়া

1. কম্পিউটারে Gmail খুলে **Settings → See all settings → Accounts and import** এ যান।
2. **Send mail as** এর পাশে **Add another email address** চাপুন। নাম `এআই একাডেমি`, ঠিকানা `academy@suhanurrahman.com`।
3. সার্ভারের তথ্য:

   | ঘর | মান |
   |---|---|
   | SMTP Server | `smtp.resend.com` |
   | Port | `465`, সাথে SSL |
   | Username | `resend` |
   | Password | Resend এর API key (Gmail এর জন্য আলাদা একটা বানিয়ে নিন) |

4. Gmail যে কোডটা পাঠাবে সেটা `academy@` ঠিকানা হয়ে আপনার Gmail এই আসবে। বসিয়ে দিন।

এভাবে পাঠানো উত্তরও Resend এর দিনে ১০০টার হিসাবে পড়ে। আরও জানতে [Gmail এর সাহায্য পাতা](https://support.google.com/mail/answer/22370)।

## ইমেইল বন্ধ থাকলে

সব আগের মতোই চলে। ভর্তি, পেমেন্ট আর ক্লাস চলবে, নোটিশ পোর্টালে দেখা যাবে। শুধু ইমেইল যাবে না, আর কেউ পাসওয়ার্ড ভুলে গেলে আপনাকে **শিক্ষার্থী** পাতা থেকে অস্থায়ী পাসওয়ার্ড বানিয়ে দিতে হবে।
