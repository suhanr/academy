import type { Lang } from "@/lib/i18n";
import type { InfoPage, PageKey } from "./pages";

// The information pages of the live site, in the same shape as src/content/pages.ts. Terms and
// privacy describe what the site really does (24 hours for the seat, who sees what, what is kept):
// when that changes, change it here too. The owner should read the legal pages before selling seats.

export const LIVE_PAGES: Record<PageKey, Record<Lang, InfoPage>> = {
  about: {
    en: {
      title: "About AI Academy",
      intro: "Live classes in Bangla. You learn to connect your own thinking with AI, and then to do your real work with it.",
      sections: [
        {
          heading: "Why we do not start with tools",
          paragraphs: [
            "New AI tools keep coming, and the button you learn today may look different tomorrow. How you explain a job to an AI does not change: who is asking, what the situation is, what exactly you want, and what the answer should look like.",
            "So we start with the pattern of thinking: how AI works, and how you put what is in your head into words it can use. Once you have that, any tool becomes easier.",
          ],
        },
        {
          heading: "Why live",
          paragraphs: ["When an AI gives you a wrong answer, you want to ask somebody why, right then. In a live class you can. You also hear the questions of the others, and often one of them is yours."],
        },
        {
          heading: "Who it is for",
          paragraphs: [
            "Students, office workers, bankers, doctors, government officers, researchers, business owners: whatever work you do. You do not need to know programming, but you do need a computer with internet, a good hand at using it, and a paid Claude subscription. The course is not for people who only have a phone.",
            "In class you practise on a task of your own: a letter, a report, a sum, something you study.",
          ],
        },
        {
          heading: "How the course runs",
          paragraphs: [
            "The course has 14 modules from basic to advanced, and each module is one class: first we understand the idea with examples, then you use it on your own work.",
            "Classes are on Google Meet. Everything around them is on this site: the routine, the button to enter, homework, files and notices.",
          ],
        },
      ],
    },
    bn: {
      title: "এআই একাডেমি সম্পর্কে",
      intro: "বাংলায় সরাসরি ক্লাস। এখানে শিখবেন নিজের চিন্তাটা এআইয়ের সাথে জোড়া লাগাতে, তারপর নিজের আসল কাজগুলো তাকে দিয়ে করাতে।",
      sections: [
        {
          heading: "টুল দিয়ে শুরু করি না কেন",
          paragraphs: [
            "নতুন এআই টুল আসতেই থাকে। আজ যে বাটন চিনবেন, কাল সেটা বদলে যেতে পারে। কিন্তু এআইকে কাজ বোঝানোর নিয়মটা বদলায় না: কে বলছেন, অবস্থাটা কী, ঠিক কী চান, আর উত্তরটা কেমন চান।",
            "তাই আমরা শুরু করি চিন্তার ধরনটা দিয়ে: এআই কীভাবে কাজ করে, আর আপনার মাথায় যা আছে সেটা তাকে কীভাবে বলবেন। এটা এসে গেলে যেকোনো টুল সহজ হয়ে যায়।",
          ],
        },
        {
          heading: "সরাসরি ক্লাস কেন",
          paragraphs: ["এআই ভুল উত্তর দিলে তখনই কাউকে জিজ্ঞেস করতে ইচ্ছা করে, কেন এমন হলো। সরাসরি ক্লাসে সেটা করা যায়। অন্যদের প্রশ্নও শোনা যায়, আর অনেক সময় তার মধ্যে নিজের প্রশ্নটাও থাকে।"],
        },
        {
          heading: "কার জন্য",
          paragraphs: [
            "শিক্ষার্থী, চাকরিজীবী, ব্যাংকার, ডাক্তার, সরকারি কর্মকর্তা, গবেষক, উদ্যোক্তা, আপনি যে কাজই করুন। প্রোগ্রামিং জানতে হয় না। তবে ইন্টারনেটসহ কম্পিউটার, সেটা ভালো চালাতে জানা আর Claude-এর পেইড সাবস্ক্রিপশন লাগবে। শুধু মোবাইল থাকলে এই কোর্স আপনার জন্য না।",
            "ক্লাসে নিজের কাজ নিয়েই অনুশীলন করবেন: একটা চিঠি, একটা রিপোর্ট, একটা হিসাব, পরীক্ষার পড়া।",
          ],
        },
        {
          heading: "কোর্স যেভাবে চলে",
          paragraphs: [
            "কোর্সে বেসিক থেকে এডভান্স ১৪টা মডিউল, আর প্রতিটা মডিউল মানে একটা ক্লাস। আগে উদাহরণ দিয়ে বিষয়টা বোঝা, তারপর নিজের কাজে সেটা করে দেখা।",
            "ক্লাস হয় গুগল মিটে। বাকি সবকিছু এই সাইটে: রুটিন, ক্লাসে ঢোকার বাটন, বাড়ির কাজ, ফাইল আর নোটিশ।",
          ],
        },
      ],
    },
  },
  terms: {
    en: {
      title: "Terms of use",
      intro: "By opening an account or taking a seat you agree to these terms.",
      sections: [
        {
          heading: "Your account",
          paragraphs: ["One account is for one person. Keep your password to yourself and do not share your login.", "You can be logged in on two devices at the same time. A login on a third device logs out the oldest one by itself."],
        },
        {
          heading: "Admission and payment",
          paragraphs: [
            "When you apply, a seat is held for you for 24 hours. In that time you send the fee and write the transaction ID on the site. We check it by hand, and then your seat is confirmed.",
            "If no payment details arrive within 24 hours, the seat can go to somebody else. Do not send money for a seat the site says is gone.",
            "The course fee does not include the paid Claude subscription you need for the classes. You buy that yourself. The refund policy says when you can get your money back. Please read it before you pay.",
          ],
        },
        {
          heading: "The classes",
          paragraphs: [
            "You have a seat in the class time you chose. Sometimes we may have to move or cancel a class. The new time is then in your portal, and we post a notice.",
            "The way into the class is for you alone: do not pass the link on. Do not record a class without the consent of the teacher and everybody in it.",
            "Treat the others with respect. We can remove somebody who keeps disturbing a class.",
          ],
        },
        {
          heading: "Files and texts",
          paragraphs: ["The files, notes and texts of the course belong to AI Academy and its teachers. Use them for your own learning. You may not sell them or publish them anywhere else."],
        },
        {
          heading: "Changes",
          paragraphs: ["We may change or improve the syllabus and the site from time to time. We will announce any big change to these terms on this site."],
        },
      ],
    },
    bn: {
      title: "ব্যবহারের শর্ত",
      intro: "অ্যাকাউন্ট খুললে বা আসন নিলে আপনি এই শর্তগুলো মেনে নিচ্ছেন।",
      sections: [
        {
          heading: "আপনার অ্যাকাউন্ট",
          paragraphs: ["একটা অ্যাকাউন্ট একজনের জন্য। পাসওয়ার্ড নিজের কাছে রাখুন, লগইন অন্য কাউকে দেবেন না।", "একসাথে দুটো ডিভাইসে লগইন থাকা যায়। তৃতীয় ডিভাইসে লগইন করলে সবচেয়ে পুরোনোটা নিজে থেকেই লগআউট হয়ে যায়।"],
        },
        {
          heading: "ভর্তি আর টাকা",
          paragraphs: [
            "আবেদন করলে ২৪ ঘণ্টা আপনার জন্য একটা আসন ধরা থাকে। এর মধ্যে ফি পাঠিয়ে সাইটে ট্রানজেকশন আইডি লিখে দেবেন। আমরা হাতে মিলিয়ে দেখি, তারপর ভর্তি কনফার্ম হয়।",
            "২৪ ঘণ্টার মধ্যে পেমেন্টের তথ্য না পেলে আসনটা অন্য কেউ নিতে পারেন। আসন আর খালি নেই লেখা দেখলে টাকা পাঠাবেন না।",
            "ক্লাসের জন্য Claude-এর পেইড সাবস্ক্রিপশন লাগে। এর টাকা কোর্স ফির মধ্যে নেই, ওটা আপনি নিজে কিনবেন। কখন টাকা ফেরত পাওয়া যায়, রিফান্ড নীতিতে লেখা আছে। টাকা দেওয়ার আগে একবার পড়ে নিন।",
          ],
        },
        {
          heading: "ক্লাস",
          paragraphs: [
            "আপনার আসন সেই সময়ের ক্লাসে, যেটা আপনি বেছে নিয়েছেন। কখনো কোনো ক্লাস সরাতে বা বাতিল করতে হতে পারে। তখন নতুন সময় পোর্টালে দেখা যায়, আর আমরা নোটিশ দিই।",
            "ক্লাসে ঢোকার পথ শুধু আপনার জন্য: লিংক অন্য কাউকে দেবেন না। শিক্ষক আর ক্লাসের সবার অনুমতি ছাড়া ক্লাস রেকর্ড করবেন না।",
            "অন্যদের সম্মান করে কথা বলুন। কেউ বারবার ক্লাস নষ্ট করলে আমরা তাকে বাদ দিতে পারি।",
          ],
        },
        {
          heading: "ফাইল আর লেখা",
          paragraphs: ["কোর্সের ফাইল, নোট আর লেখার মালিক এআই একাডেমি আর এর শিক্ষকরা। নিজের শেখার জন্য ব্যবহার করবেন। বিক্রি করা বা অন্য কোথাও প্রকাশ করা যাবে না।"],
        },
        {
          heading: "পরিবর্তন",
          paragraphs: ["সিলেবাস আর সাইট আমরা সময়ে সময়ে বদলাতে বা আরও ভালো করতে পারি। শর্তে বড় কোনো পরিবর্তন হলে এই সাইটেই জানাব।"],
        },
      ],
    },
  },
  privacy: {
    en: {
      title: "Privacy policy",
      intro: "What we keep about you, why we keep it, and who can see it.",
      sections: [
        {
          heading: "What we keep",
          paragraphs: [
            "Your name, email and mobile number, and your occupation and district if you give them. Your password is kept as a one-way hash: nobody can read it, not even we.",
            "Your class time, your attendance, your homework and our answers to it.",
            "For the payment: the amount, whether it was bKash, Nagad, Rocket or a bank, the number or account you sent it from and the transaction ID. We never ask for your bKash, Nagad or Rocket PIN, your bank password, a code from an SMS, or a card number.",
          ],
        },
        {
          heading: "Logins and devices",
          paragraphs: [
            "For each login we keep the time, the IP address and the kind of browser. This is how the two-device limit works, and you can see your own devices in your profile and log them out.",
            "We remember up to ten browsers you have used, and note it when your account is opened on a completely new one. If email is switched on for the site, you also get an email then.",
          ],
        },
        {
          heading: "Google Meet and email",
          paragraphs: ["Classes are on Google Meet, which belongs to Google. What you say, show or write there goes through Google, and its own privacy policy applies. The others in the class see the name you use there.", "If email is switched on for the site, a mail service delivers our emails to you. It gets your address and the text of the email for that."],
        },
        {
          heading: "Why we need it",
          paragraphs: [
            "To run your account and your classes, to match payments, to reach you when a class changes, and to keep the site safe. We do not sell your data. There are no ads and no outside trackers on this site.",
            "The owner and the admins of the site can see your data where they need it to run the course. Other students cannot see it on this site.",
          ],
        },
        { heading: "Cookies", paragraphs: ["One cookie keeps you logged in, one remembers your language and one recognises a browser you have used before. Admins have a few more for their own work. There are no advertising cookies."] },
        { heading: "Your choices", paragraphs: ["You can change your name and password in your profile. You can ask us to correct or delete the data of your account."] },
      ],
    },
    bn: {
      title: "গোপনীয়তা নীতি",
      intro: "আপনার কোন তথ্য আমরা রাখি, কেন রাখি, আর কে দেখতে পায়।",
      sections: [
        {
          heading: "যা যা রাখি",
          paragraphs: [
            "আপনার নাম, ইমেইল আর মোবাইল নম্বর। পেশা আর জেলা দিলে সেটাও। পাসওয়ার্ড রাখি এমনভাবে বদলে, যা থেকে আসলটা কেউ পড়তে পারে না, আমরাও না।",
            "আপনার ক্লাসের সময়, হাজিরা, বাড়ির কাজ আর তাতে আমাদের উত্তর।",
            "পেমেন্টের জন্য: কত টাকা, বিকাশ, নগদ, রকেট না ব্যাংক, কোন নম্বর বা অ্যাকাউন্ট থেকে পাঠালেন আর ট্রানজেকশন আইডি। বিকাশ, নগদ বা রকেটের পিন, ব্যাংকের পাসওয়ার্ড, এসএমএসে আসা কোড বা কার্ডের নম্বর আমরা কখনো চাই না।",
          ],
        },
        {
          heading: "লগইন আর ডিভাইস",
          paragraphs: [
            "প্রতিবার লগইনের সময়, আইপি ঠিকানা আর কোন ধরনের ব্রাউজার, এটুকু রাখি। এটা দিয়েই একসাথে দুই ডিভাইসের নিয়মটা চলে। প্রোফাইল থেকে নিজের ডিভাইসগুলো দেখতে আর লগআউট করতে পারবেন।",
            "আপনার ব্যবহার করা সর্বোচ্চ দশটা ব্রাউজার আমরা মনে রাখি। একেবারে নতুন কোনো ব্রাউজারে অ্যাকাউন্ট খুললে সেটা লিখে রাখি। সাইটের ইমেইল চালু থাকলে আপনার কাছে তখন একটা ইমেইলও যায়।",
          ],
        },
        {
          heading: "গুগল মিট আর ইমেইল",
          paragraphs: ["ক্লাস হয় গুগল মিটে, যেটা গুগলের। সেখানে যা বলেন, দেখান বা লেখেন, তা গুগলের মাধ্যমে যায়, আর সেখানে গুগলের নিজের গোপনীয়তা নীতি চলে। ক্লাসের অন্যরা আপনার সেখানকার নামটা দেখতে পান।", "সাইটের ইমেইল চালু থাকলে একটা ইমেইল সেবা আমাদের ইমেইল আপনার কাছে পৌঁছে দেয়। এর জন্য আপনার ঠিকানা আর ইমেইলের লেখা তাদের কাছে যায়।"],
        },
        {
          heading: "কী কাজে লাগে",
          paragraphs: [
            "অ্যাকাউন্ট আর ক্লাস চালাতে, পেমেন্ট মিলিয়ে নিতে, ক্লাসের সময় বদলালে জানাতে আর সাইট নিরাপদ রাখতে। আপনার তথ্য আমরা বিক্রি করি না। এই সাইটে বিজ্ঞাপন বা বাইরের কোনো ট্র্যাকার নেই।",
            "কোর্স চালানোর দরকারে সাইটের মালিক আর অ্যাডমিনরা আপনার তথ্য দেখতে পারেন। অন্য শিক্ষার্থীরা এই সাইটে তা দেখতে পান না।",
          ],
        },
        { heading: "কুকি", paragraphs: ["একটা কুকি আপনাকে লগইন রাখে, একটা ভাষা মনে রাখে, আর একটা আপনার আগের ব্যবহার করা ব্রাউজারটা চিনে নেয়। অ্যাডমিনদের কাজের জন্য আরও দু-একটা থাকে। বিজ্ঞাপনের কোনো কুকি নেই।"] },
        { heading: "আপনি যা করতে পারেন", paragraphs: ["প্রোফাইল থেকে নাম আর পাসওয়ার্ড বদলাতে পারবেন। অ্যাকাউন্টের তথ্য ঠিক করতে বা মুছে দিতে আমাদের বলতে পারেন।"] },
      ],
    },
  },
  refund: {
    en: {
      title: "Refund policy",
      intro: "When you can get your money back.",
      sections: [
        {
          heading: "After your admission",
          paragraphs: [
            "If the course is not what you expected, contact us within 7 days of your admission and we will review your request. Requests are judged case by case, for example on how many classes you were in.",
            "Approved refunds are returned through the same way you paid: bKash, Nagad, Rocket or bank transfer.",
          ],
        },
        { heading: "If you could not be admitted", paragraphs: ["If you paid but we cannot give you a seat, because every slot is full for example, you get your money back or a seat in the next slot, whichever you prefer."] },
        { heading: "If a class does not take place", paragraphs: ["A cancelled class alone is not refunded. If we have to stop a whole slot, we return the fee for the classes that were not held, or you can change to another slot."] },
      ],
    },
    bn: {
      title: "রিফান্ড নীতি",
      intro: "কখন টাকা ফেরত পাওয়া যায়।",
      sections: [
        {
          heading: "ভর্তির পরে",
          paragraphs: [
            "কোর্সটা যেমন ভেবেছিলেন তেমন না হলে, ভর্তির ৭ দিনের মধ্যে আমাদের জানান। আমরা আপনার অনুরোধ দেখব। প্রতিটা অনুরোধ আলাদা করে দেখা হয়, যেমন আপনি কয়টা ক্লাসে ছিলেন।",
            "ফেরত মঞ্জুর হলে যেভাবে টাকা দিয়েছিলেন, সেভাবেই ফেরত যাবে: বিকাশ, নগদ, রকেট বা ব্যাংকে।",
          ],
        },
        { heading: "ভর্তি করা না গেলে", paragraphs: ["টাকা দেওয়ার পরও আসন দিতে না পারলে, যেমন সব স্লট ভরে গেলে, টাকা ফেরত পাবেন, বা চাইলে পরের স্লটে আসন নিতে পারবেন।"] },
        { heading: "ক্লাস না হলে", paragraphs: ["একটা ক্লাস বাতিল হলে তার জন্য আলাদা করে টাকা ফেরত দেওয়া হয় না। পুরো একটা স্লট বন্ধ করতে হলে যে ক্লাসগুলো হয়নি, সেগুলোর ফি ফেরত দেব, বা চাইলে অন্য স্লটে যেতে পারবেন।"] },
      ],
    },
  },
};
