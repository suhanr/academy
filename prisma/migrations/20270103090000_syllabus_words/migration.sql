-- The live course in simpler words, and what one needs for it: a computer and a paid Claude plan.
-- A text goes in only where the old shipped one still stands: what the owner has typed in stays.
UPDATE "Course" SET "summary" = 'আপনি কী চান, সেটা এআইকে ঠিকমতো বোঝাতে শিখুন। তারপর লেখা, রিসার্চ, হিসাব, ছবি, ভিডিও, সব কাজে তাকে খাটান। ১৪টা লাইভ ক্লাস, বেসিক থেকে এডভান্স।'
WHERE "kind" = 'LIVE' AND replace("summary", chr(13), '') = 'মাথায় যা ভাবছেন, সেটা এআইকে ঠিকমতো বোঝাতে শিখুন। তারপর লেখা, রিসার্চ, ডেটা, ছবি, ভিডিও, নিজের কাজটা করিয়ে নিন। ১৪টা লাইভ ক্লাস, বেসিক থেকে এডভান্স।';
UPDATE "Course" SET "description" = 'একটা মডিউল মানে একটা ক্লাস। যেটা ভালো লাগে খুলে দেখুন, আর ভেতরের ছোট কাজটা এখনই নিজে করে ফেলুন।'
WHERE "kind" = 'LIVE' AND replace("description", chr(13), '') = 'প্রতিটা মডিউল মানে একটা ক্লাস। যেকোনোটা খুলুন, কী শিখবেন দেখুন, আর ছোট একটা কাজ এখানেই নিজে করে দেখুন।';
UPDATE "Course" SET "outcomes" = 'কী চান, সেটা এআইকে গুছিয়ে বলতে পারবেন, আর ঠিক সেটাই বের করে আনতে পারবেন
ChatGPT, Claude, Gemini, কোন কাজে কোনটা লাগবে নিজেই বুঝবেন
লেখালেখি, রিসার্চ, হিসাব আর অফিসের কাজ কম সময়ে শেষ করতে পারবেন
এআই ভুল বললে ধরতে পারবেন, খবর আর তথ্য যাচাই করতে পারবেন
নিজের পোস্টার আর পণ্যের ছবি বানাতে পারবেন, ভিডিও বানিয়ে এডিটও করতে পারবেন
কোড না জেনেও নিজের কাজের ছোট টুল আর অটোমেশন বানাতে পারবেন'
WHERE "kind" = 'LIVE' AND replace("outcomes", chr(13), '') = 'নিজের চিন্তাটা গুছিয়ে এআইকে বলতে পারবেন, আর যা চান তা বের করে আনতে পারবেন
ChatGPT, Claude, Gemini, কোন কাজে কোনটা নেবেন নিজেই ঠিক করতে পারবেন
লেখা, রিসার্চ, ডেটা আর অফিসের কাজ কম সময়ে গুছিয়ে করতে পারবেন
এআইয়ের ভুল ধরতে আর তথ্য যাচাই করতে পারবেন
ছবি ডিজাইন করতে, আর নিজের একটা ভিডিও বানিয়ে এডিট করতে পারবেন
কোড না জেনেও নিজের ছোট টুল আর অটোমেশন বানাতে পারবেন';
UPDATE "Course" SET "requirements" = 'Claude-এর পেইড সাবস্ক্রিপশন। এটা মাস্ট, ফ্রি দিয়ে হবে না। এর টাকা কোর্স ফির মধ্যে নেই।
একটা কম্পিউটার আর ভালো ইন্টারনেট। ডেস্কটপ বা ল্যাপটপ, যেটা আছে সেটাতেই হবে।
কম্পিউটারে হাত পাকা হতে হবে। ফাইল খোঁজা, ডাউনলোড, কপি পেস্ট, এগুলো যেন ক্লাসে শিখতে না হয়।
ক্রিয়েটিভ মাইন্ডসেট। নতুন কিছু বানানোর ইচ্ছা থাকলেই জমবে।
শুধু মোবাইল আছে? তাহলে এই কোর্সটা আপনার জন্য না। আগে একটা কম্পিউটার ম্যানেজ করুন।'
WHERE "kind" = 'LIVE' AND replace("requirements", chr(13), '') = 'ইন্টারনেটসহ একটা ফোন বা কম্পিউটার। ডেটা, ভিডিও আর টুল বানানোর ক্লাসে কম্পিউটার হলে সুবিধা
বাংলায় মেসেজ লিখতে পারা। প্রোগ্রামিং জানতে হয় না';
UPDATE "Lesson" l SET "description" = 'এআই মানুষের মতো বোঝে না। সে একটার পর একটা শব্দ আন্দাজ করে উত্তর সাজায়। এই জিনিসটা একবার নিজের চোখে দেখলেই বুঝবেন, কেন সে কখনো দারুণ উত্তর দেয়, আবার কখনো ভুল কথাও খুব জোর দিয়ে বলে।'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'machine' AND l."description" = 'এআই একটার পর একটা শব্দ আন্দাজ করে উত্তর বানায়। ব্যাপারটা একবার নিজের চোখে দেখলে বুঝবেন, কেন সে কখনো দারুণ উত্তর দেয়, আবার কখনো ভুল কথাও ঠিক কথার মতো করে বলে।';
UPDATE "Lesson" l SET "title" = 'এআইকে ঠিকমতো বুঝিয়ে বলা'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'brief' AND l."title" = 'মাথার চিন্তা এআইকে বোঝানো';
UPDATE "Lesson" l SET "description" = 'আপনার মাথায় কী চলছে, এআই সেটা জানে না। তাই খুলে বলতে হয়: কী চান, কার জন্য চান, কেমন হলে আপনার ভালো লাগবে। প্রথম উত্তর পছন্দ না হলে কী বলে সেটা ঠিক করাবেন, সেটাও শিখবেন।'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'brief' AND l."description" = 'আপনার মাথায় কী আছে, এআই তা দেখতে পায় না। কী চান, কার জন্য চান, কেমন হলে ভালো হয়, চিন্তাটা এভাবে ভেঙে বলতে শিখবেন। আর প্রথম উত্তরেই না থেমে কথা চালিয়ে যেতে শিখবেন।';
UPDATE "Lesson" l SET "title" = 'কোন কাজ কোন এআইকে দেবেন'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'choose' AND l."title" = 'কোন কাজে কোন এআই, কোনটা নিজে';
UPDATE "Lesson" l SET "description" = 'ChatGPT, Claude, Gemini তিনটাকে একই কাজ দিয়ে পাশাপাশি দেখবেন, কে কোনটা ভালো পারে। কোন কাজ এআইকে দেবেন, কোনটা নিজে করবেন, আর কোন তথ্য ভুলেও দেবেন না, সেটাও ঠিক করে ফেলবেন।'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'choose' AND l."description" = 'ChatGPT, Claude, Gemini আর অন্য টুলগুলো একই কাজে পাশাপাশি চালিয়ে দেখবেন। কোন কাজ কাকে দেবেন, কোনটা নিজের হাতে রাখবেন, আর কোন তথ্য কখনোই দেবেন না, সব মিলিয়ে নিজের একটা নিয়ম বানাবেন।';
UPDATE "Lesson" l SET "title" = 'ইমেইল, সিভি আর রিপোর্ট লেখা'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'writing' AND l."title" = 'প্রফেশনাল লেখালেখি';
UPDATE "Lesson" l SET "description" = 'ইমেইল, আবেদন, সিভি, রিপোর্ট, প্রস্তাব। লিখবে এআই, কিন্তু পড়ে মনে হবে আপনিই লিখেছেন। একই কথা বসকে একভাবে বলতে হয়, কাস্টমারকে আরেকভাবে। সেটাও শিখবেন।'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'writing' AND l."description" = 'ইমেইল, আবেদন, সিভি, রিপোর্ট, প্রস্তাব। এআই লিখবে, কিন্তু পড়ে যেন মনে হয় আপনারই লেখা। কাকে লিখছেন আর কী চান, সেটা বুঝে একই কথা আলাদা করে বলতে শিখবেন।';
UPDATE "Lesson" l SET "description" = 'বড় একটা প্রশ্নকে ছোট ছোট প্রশ্নে ভেঙে উত্তর খুঁজবেন। কোন সূত্র বিশ্বাস করা যায়, সেটা চিনবেন। দশটা লেখা পড়ে এক পাতায় আনবেন। নিজের পিডিএফ বা ফাইল থেকেও উত্তর বের করবেন।'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'research' AND l."description" = 'একটা বড় প্রশ্নকে ছোট ছোট প্রশ্নে ভেঙে উত্তর খুঁজবেন। ভালো সূত্র চিনবেন, দশটা লেখা পড়ে এক পাতায় আনবেন। আর নিজের পিডিএফ বা ফাইল থেকেও উত্তর বের করতে শিখবেন।';
UPDATE "Lesson" l SET "title" = 'তথ্য ঠিক কি না, যাচাই করা'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'verify' AND l."title" = 'তথ্য যাচাই';
UPDATE "Lesson" l SET "description" = 'এআইয়ের উত্তরে কোন কথাটা আগে দেখে নিতে হবে, সেটা চট করে ধরতে শিখবেন। ফেসবুকে ঘুরছে এমন খবর, ছবি আর ভিডিও আসল কি না, সেটাও কয়েক ধাপে দেখে নিতে পারবেন।'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'verify' AND l."description" = 'এআইয়ের উত্তরে কোন কথাটা মিলিয়ে দেখতে হবে, চট করে ধরতে শিখবেন। সাথে খবর, ছবি আর ভিডিও আসল কি না, সেটা দেখার সহজ কয়েকটা ধাপ।';
UPDATE "Lesson" l SET "title" = 'এক্সেল আর ডেটা থেকে উত্তর বের করা'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'data' AND l."title" = 'ডেটা অ্যানালাইসিস';
UPDATE "Lesson" l SET "description" = 'এক্সেলের সূত্র মুখস্থ না থাকলেও চলবে। হিসাবের ফাইলটা এআইকে দিয়ে সোজা বাংলায় প্রশ্ন করবেন। কোন প্রশ্ন করলে কাজে লাগবে, কোন গ্রাফে বোঝা সহজ, আর এআইয়ের হিসাব নিজে মিলিয়ে নেবেন কীভাবে, সব শিখবেন।'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'data' AND l."description" = 'এক্সেলের সূত্র মুখস্থ না করেও হিসাবের ফাইল থেকে উত্তর বের করা যায়। কোন প্রশ্ন করবেন, কোন গ্রাফ নেবেন, আর এআইয়ের হিসাবটা নিজে মিলিয়ে নেবেন কীভাবে, এগুলোই শিখবেন।';
UPDATE "Lesson" l SET "title" = 'মিটিং, রিপোর্ট আর স্লাইড'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'office' AND l."title" = 'অফিসের কাজ: মিটিং, রিপোর্ট, স্লাইড';
UPDATE "Lesson" l SET "description" = 'এক ঘণ্টা মিটিং হলো। সেখান থেকে কে কী করবে তার তালিকা, তারপর ইমেইল, তারপর রিপোর্ট, শেষে স্লাইড। এক কাজের ফল দিয়ে পরের কাজ কীভাবে করবেন, পুরোটা একবার নিজের হাতে করবেন।'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'office' AND l."description" = 'এক ঘণ্টার মিটিং থেকে কাজের তালিকা, সেখান থেকে ইমেইল, তারপর রিপোর্ট আর স্লাইড। একটা কাজের ফল পরের কাজে কীভাবে লাগাবেন, পুরো পথটা একবার নিজে হেঁটে দেখবেন।';
UPDATE "Lesson" l SET "title" = 'ছবি আর ডিজাইন বানানো'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'image' AND l."title" = 'ছবি আর ডিজাইন';
UPDATE "Lesson" l SET "description" = 'পোস্টার, থাম্বনেইল, পণ্যের ছবি। মাথায় যেমন ছবি ভাবছেন, সেটা কথায় বলতে শিখবেন: ছবিতে কী থাকবে, পেছনে কী থাকবে, আলো কেমন হবে। এআই দিয়ে বানানো ছবি কোথায় দেওয়া ঠিক আর কোথায় না, সেটাও জানবেন।'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'image' AND l."description" = 'পোস্টার, থাম্বনেইল, পণ্যের ছবি। মাথার ভেতরের ছবিটাকে কথায় আনতে শিখবেন: কী আছে, কোথা থেকে দেখা, আলো কেমন, কোন ধরনে আঁকা। সাথে এআই ছবি ব্যবহারের ঠিক আর বেঠিক।';
UPDATE "Lesson" l SET "title" = 'ভিডিওর গল্প আর শট সাজানো'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'video' AND l."title" = 'ভিডিও বানানো: গল্প থেকে ফুটেজ';
UPDATE "Lesson" l SET "description" = 'ভালো ভিডিওর শুরু হয় ভালো গল্প দিয়ে। এআইকে সাথে নিয়ে আইডিয়া বের করবেন, স্ক্রিপ্ট লিখবেন, শট সাজাবেন। তারপর ঠিক করবেন কোন শট নিজে তুলবেন আর কোনটা এআই দিয়ে বানাবেন।'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'video' AND l."description" = 'ভিডিও শুরু হয় গল্প থেকে, টুল থেকে না। এআই দিয়ে আইডিয়া, স্ক্রিপ্ট আর শট সাজাবেন। তারপর কোন শট ফোনে তুলবেন আর কোনটা এআই দিয়ে বানাবেন, সেটা ঠিক করবেন।';
UPDATE "Lesson" l SET "description" = 'এখন লেখা কাটলেই ভিডিও কেটে যায়। বাড়তি কথা ফেলে দেবেন, ক্যাপশন বসাবেন, আওয়াজ পরিষ্কার করবেন। আর লম্বা একটা ভিডিও থেকে কয়েকটা ছোট ভিডিও বের করে নেবেন।'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'edit' AND l."description" = 'লেখা কাটলে ভিডিও কাটে, এখন এডিট এত সহজ। অপ্রয়োজনীয় কথা বাদ দেওয়া, ক্যাপশন বসানো, শব্দ পরিষ্কার করা, আর একটা লম্বা ভিডিও থেকে কয়েকটা ছোট ভিডিও বানানো শিখবেন।';
UPDATE "Lesson" l SET "title" = 'কোড ছাড়াই নিজের টুল বানানো'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'tool' AND l."title" = 'কোড না জেনে নিজের ছোট টুল';
UPDATE "Lesson" l SET "description" = 'নিজের কাজের জন্য একটা ক্যালকুলেটর, একটা ফর্ম বা হিসাব রাখার পাতা। কী চান মুখে বলবেন, এআই বানিয়ে দেবে। আপনি চালিয়ে দেখবেন, ভুল পেলে বলবেন, সে ঠিক করবে।'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'tool' AND l."description" = 'নিজের কাজের জন্য একটা ক্যালকুলেটর, ফর্ম বা হিসাবের পাতা। কী চান সেটা মুখে বলবেন, এআই বানাবে। আপনি চালিয়ে দেখবেন, ভুল ধরবেন, আবার বলবেন।';
UPDATE "Lesson" l SET "description" = 'রোজ একই কাজ হাতে না করে একবার সাজিয়ে দিন, তারপর সে নিজেই চলবে। কোন কাজ এআই একা করবে, কোথায় আপনি দেখে হ্যাঁ বলবেন, আর অচেনা মেসেজ দিয়ে কেউ এআইকে ঠকাতে চাইলে কী করবেন, সব নিজে করে শিখবেন।'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'agent' AND l."description" = 'একই কাজ রোজ রোজ হাতে করার বদলে একবার সাজিয়ে দেওয়া। কোন ধাপ এআই নিজে করবে, কোথায় মানুষ দেখে হ্যাঁ বলবে, আর অচেনা মেসেজ এআইকে কীভাবে ঠকাতে পারে, সব হাতে-কলমে।';
UPDATE "Lesson" l SET "title" = 'নিজের একটা কাজ, শুরু থেকে শেষ'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'project' AND l."title" = 'নিজের প্রজেক্ট, শুরু থেকে শেষ';
UPDATE "Lesson" l SET "description" = 'প্রথম ক্লাসে যে কাজটা বেছে নিয়েছিলেন, এবার সেটা পুরোটা শেষ করবেন। রিসার্চ, লেখা, হিসাব, ছবি, ভিডিও, যেটা যেটা লাগে সব মিলিয়ে। তারপর ক্লাসে সবাইকে দেখাবেন।'
FROM "Module" m JOIN "Course" c ON c."id" = m."courseId"
WHERE l."moduleId" = m."id" AND c."kind" = 'LIVE' AND l."key" = 'project' AND l."description" = 'প্রথম ক্লাসে যে কাজটা বেছে নিয়েছিলেন, এবার সেটা পুরোটা করবেন। রিসার্চ, লেখা, ডেটা, ছবি বা ভিডিও, যা যা লাগে সব মিলিয়ে। তারপর ক্লাসে সবার সামনে দেখাবেন।';
