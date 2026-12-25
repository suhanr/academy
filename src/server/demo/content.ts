// The academy's flagship course, added once to every site (see seed.ts). It is a normal course:
// the owner edits it in the builder, and the VIDEO and LIVE blocks wait for the trainer's material.
import { commonSense } from "./modules/m1-common-sense";
import { language } from "./modules/m2-language";
import { logic } from "./modules/m3-logic";
import { response } from "./modules/m4-response";
import { thinking } from "./modules/m5-thinking";
import { prompt } from "./modules/m6-prompt";
import { verify } from "./modules/m7-verify";
import { tools } from "./modules/m8-tools";
import type { DemoCourse } from "./types";

export const FLAGSHIP: DemoCourse = {
  slug: "commonsense-ai",
  title: "কমনসেন্স দিয়ে এআই",
  summary: "কোনো একটা টুলের ক্লাস না। এআই কীভাবে ভাবে সেটা বুঝে, যেকোনো টুলকে ঠিকভাবে কাজ বুঝিয়ে দেওয়ার কোর্স।",
  description: `
শিক্ষক, ব্যাংকার, সরকারি কর্মকর্তা, দোকানি, ছাত্র বা চাকরিজীবী, যে কাজই করুন, এই কোর্স আপনার জন্য। কোনো কারিগরি জ্ঞান লাগবে না। লাগবে শুধু যে কমনসেন্স আপনার আগে থেকেই আছে।

টুলের বোতাম কয়েক মাস পরপর বদলায়। তাই এখানে বোতাম শেখানো হয় না। শুরুতে দেখবেন এআই কীভাবে উত্তর বানায়, আর কেন মাঝে মাঝে জোর দিয়ে ভুল বলে। তারপর শিখবেন নিজের কথা পরিষ্কার করা, বড় কাজ ছোট ধাপে ভাঙা, এআইকে কাজ বুঝিয়ে দেওয়া আর উত্তর মিলিয়ে নেওয়া।

মোট আটটা মডিউল, প্রতিটায় তিনটা পাঠ। প্রতিটা পাঠ শুরু হয় চেনা একটা ঘটনা দিয়ে: মুদি দোকান, চেম্বার, স্কুল, ব্যাংকের শাখা। বেশির ভাগ পাঠে নিজের হাতে করার কিছু আছে, আর ছাপিয়ে নেওয়ার মতো তিনটা কাজের পাতা আছে।

প্রথম মডিউল ফ্রি। আগে পড়ে দেখুন, ভালো লাগলে এগোন।
`.trim(),
  priceBdt: 1500,
  category: "skills",
  level: "BEGINNER",
  coverTheme: 1,
  instructorTitle: "কোর্সের প্রশিক্ষক",
  outcomes: [
    "এআই কীভাবে উত্তর বানায়, আর কেন ভুল বলে, সহজ কথায় বুঝিয়ে বলতে পারবেন",
    "ঝাপসা কথাকে সংখ্যা, তারিখ আর নাম দিয়ে পরিষ্কার করতে পারবেন",
    "বড় একটা কাজ ছোট ধাপে ভেঙে ঠিক ক্রমে সাজাতে পারবেন",
    "ভূমিকা, প্রসঙ্গ, কাজ আর ফরম্যাট দিয়ে যেকোনো টুলের জন্য প্রম্পট লিখতে পারবেন",
    "কোন কাজ এআইকে দেবেন আর কোনটা নিজের হাতে রাখবেন, ঠিক করতে পারবেন",
    "তিন ধাপে তথ্য মিলিয়ে লুকানো ভুল ধরতে পারবেন",
    "গোপন তথ্য না দিয়েও এআই দিয়ে কাজ সারতে পারবেন",
    "নিজের পেশার একটা প্রম্পট খাতা হাতে নিয়ে কোর্স শেষ করবেন",
  ],
  requirements: ["একটা স্মার্টফোন বা কম্পিউটার, আর ইন্টারনেট", "যেকোনো একটা চ্যাট টুল, ফ্রি হলেই চলবে", "বাংলা পড়তে আর মোবাইলে লিখতে পারা", "সপ্তাহে দুই-তিন ঘণ্টা সময়"],
  modules: [commonSense, language, logic, response, thinking, prompt, verify, tools],
};
