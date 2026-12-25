import type { securityEn } from "./security.en";

export const securityBn: Record<keyof typeof securityEn, string> = {
  "admin.nav.security": "সিকিউরিটি",
  "security.error.wrongPassword": "পাসওয়ার্ডটি ঠিক হয়নি।",
  "security.error.wrongCode": "কোডটি ঠিক হয়নি, অথবা আগেই একবার ব্যবহার হয়ে গেছে। অ্যাপে নতুন কোড এলে সেটা লিখুন।",
  "security.error.expired": "সময় শেষ, অথবা অনেকবার ভুল কোড দেওয়া হয়েছে। আবার লগইন করুন।",
};
