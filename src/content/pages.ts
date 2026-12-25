import type { Lang } from "@/lib/i18n";

// Long-form text of the information pages. Kept apart from the UI dictionary because it is prose,
// not labels. Terms and privacy describe what the site really does (device limit, name over the
// video, what is logged and for how long): when that changes, change it here too. The owner should
// read the legal pages (terms, privacy, refund) before selling courses.

export type PageSection = { heading: string; paragraphs: string[] };
export type InfoPage = { title: string; intro: string; sections: PageSection[] };
export type PageKey = "about" | "terms" | "privacy" | "refund";

export const PAGES: Record<PageKey, Record<Lang, InfoPage>> = {
  about: {
    en: {
      title: "About Shikhi.AI",
      intro: "We do not drill tools. We teach how AI thinks, and how to tell it clearly what you need.",
      sections: [
        {
          heading: "Why we do not start with tools",
          paragraphs: [
            "New AI tools keep coming, and the button you learn today may look different tomorrow. How you explain a job to an AI does not change: who is asking, what the situation is, what exactly you want, and what the answer should look like.",
            "That is what we call common sense: connecting your own thinking to the way AI thinks. Once you have it, any tool becomes easier.",
          ],
        },
        {
          heading: "Who it is for",
          paragraphs: [
            "Students, office workers, bankers, doctors, government officers, researchers, business owners: whatever work you do. You do not need to know programming.",
            "The examples come from everyday work: a letter, a report, a sum, an exam, a note for a patient.",
          ],
        },
        {
          heading: "How a course runs",
          paragraphs: [
            "Lessons are short and come in steps, from easy to harder. A lesson can hold a video, a text, a quiz, a worksheet or an exercise. In the exercises you try things out yourself.",
            "The site remembers where you stopped, on a phone as well as on a computer. When a course has a live class, you book a seat and ask the trainer directly.",
            "When you finish every lesson of a course you get a certificate. It carries a code, and anyone can check that code on this site.",
          ],
        },
        {
          heading: "In Bangla",
          paragraphs: [
            "We write and teach in easy Bangla, without heavy words. The site itself can also be read in English: change the language in the menu.",
          ],
        },
        {
          heading: "Look first, then decide",
          paragraphs: [
            "Some courses have free lessons. Anyone can open them, without an account. The other lessons open for the students of the course, and while they watch, their own name and email are shown lightly over the video.",
          ],
        },
      ],
    },
    bn: {
      title: "Shikhi.AI সম্পর্কে",
      intro: "আমরা টুল মুখস্থ করাই না। আমরা শেখাই এআই কীভাবে ভাবে, আর তাকে কীভাবে পরিষ্কার করে কাজ বুঝিয়ে দিতে হয়।",
      sections: [
        {
          heading: "টুল দিয়ে শুরু করি না কেন",
          paragraphs: [
            "নতুন এআই টুল আসতেই থাকে। আজ যে বাটন চিনবেন, কাল সেটা বদলে যেতে পারে। কিন্তু এআইকে কাজ বোঝানোর নিয়মটা বদলায় না: কে বলছেন, অবস্থাটা কী, ঠিক কী চান, আর উত্তরটা কেমন চান।",
            "এটাকেই আমরা বলি কমনসেন্স: এআইয়ের চিন্তার ধরনের সাথে নিজের চিন্তাকে মেলাতে পারা। এটা এসে গেলে যেকোনো টুল সহজ হয়ে যায়।",
          ],
        },
        {
          heading: "কার জন্য",
          paragraphs: [
            "শিক্ষার্থী, চাকরিজীবী, ব্যাংকার, ডাক্তার, সরকারি কর্মকর্তা, গবেষক, উদ্যোক্তা, আপনি যে কাজই করুন। প্রোগ্রামিং জানতে হয় না।",
            "উদাহরণগুলো রোজকার কাজের: একটা চিঠি, একটা রিপোর্ট, একটা হিসাব, পরীক্ষার পড়া, রোগীর জন্য লেখা একটা নোট।",
          ],
        },
        {
          heading: "কোর্স যেভাবে চলে",
          paragraphs: [
            "পাঠগুলো ছোট, আর ধাপে ধাপে সাজানো, সহজ থেকে কঠিন। একটা পাঠে ভিডিও, লেখা, কুইজ, ওয়ার্কশিট বা অনুশীলন থাকতে পারে। অনুশীলনে আপনি নিজে করে দেখেন।",
            "ফোনে হোক বা কম্পিউটারে, কোথায় থেমেছিলেন সাইট সেটা মনে রাখে। কোর্সে লাইভ ক্লাস থাকলে আসন বুক করে ট্রেইনারকে সরাসরি প্রশ্ন করতে পারবেন।",
            "কোর্সের সব পাঠ শেষ করলে সার্টিফিকেট পাবেন। তাতে একটা কোড থাকে, এই সাইটেই যে কেউ সেটা মিলিয়ে দেখতে পারে।",
          ],
        },
        {
          heading: "সহজ বাংলায়",
          paragraphs: [
            "আমরা সহজ বাংলায় লিখি আর শেখাই, কঠিন শব্দ ছাড়া। সাইটটা চাইলে ইংরেজিতেও পড়া যায়, মেনু থেকে ভাষা বদলে নিন।",
          ],
        },
        {
          heading: "আগে দেখুন, তারপর ঠিক করুন",
          paragraphs: [
            "কিছু কোর্সে ফ্রি পাঠ থাকে। সেগুলো অ্যাকাউন্ট ছাড়াই যে কেউ দেখতে পারে। বাকি পাঠ খোলে শুধু সেই কোর্সের শিক্ষার্থীদের জন্য। তখন ভিডিওর ওপর হালকা করে শিক্ষার্থীর নিজের নাম আর ইমেইল দেখা যায়।",
          ],
        },
      ],
    },
  },
  terms: {
    en: {
      title: "Terms of use",
      intro: "By opening an account or enrolling in a course you agree to these terms.",
      sections: [
        {
          heading: "Your account",
          paragraphs: [
            "One account is for one person. Keep your password to yourself and do not share your login.",
            "You can be logged in on two devices at a time. A login on a third device logs out the oldest one. A video plays in one place at a time.",
          ],
        },
        {
          heading: "Enrolling and paying",
          paragraphs: [
            "A free course opens at once. For a paid course you send a request, we confirm the payment, and then the course opens in your dashboard.",
            "The refund policy says when money can be returned. Please read it before you pay.",
          ],
        },
        {
          heading: "Course content",
          paragraphs: [
            "The videos, texts, quizzes and other course material belong to Shikhi.AI and its trainers. You may use them for your own learning. Recording, copying, downloading, uploading elsewhere or selling them is not allowed. Worksheets that have a download button may be downloaded for your own use.",
            "Your name and email are shown over the video while you watch, so a copy can be traced back to the account it came from.",
          ],
        },
        {
          heading: "Fair use",
          paragraphs: [
            "Do not try to get around the video protection, overload the site or reach the data of other students. A player that fetches a video much faster than anyone can watch it is stopped, and we are told. We may close an account that breaks these rules.",
          ],
        },
        {
          heading: "Changes",
          paragraphs: [
            "We may improve or change the courses and the site. If these terms change in an important way, we say so on this site.",
          ],
        },
      ],
    },
    bn: {
      title: "ব্যবহারের শর্ত",
      intro: "অ্যাকাউন্ট খুললে বা কোনো কোর্সে ভর্তি হলে আপনি এই শর্তগুলো মেনে নিচ্ছেন।",
      sections: [
        {
          heading: "আপনার অ্যাকাউন্ট",
          paragraphs: [
            "একটা অ্যাকাউন্ট একজনের জন্য। পাসওয়ার্ড নিজের কাছে রাখুন, লগইন অন্য কাউকে দেবেন না।",
            "একসাথে দুটো ডিভাইসে লগইন থাকা যায়। তৃতীয় ডিভাইসে লগইন করলে সবচেয়ে পুরোনোটা নিজে থেকেই লগআউট হয়ে যায়। ভিডিও একসময়ে এক জায়গাতেই চলে।",
          ],
        },
        {
          heading: "ভর্তি আর টাকা",
          paragraphs: [
            "ফ্রি কোর্স সাথে সাথে খুলে যায়। পেইড কোর্সে আপনি অনুরোধ পাঠান, আমরা পেমেন্ট মিলিয়ে নিই, তারপর কোর্সটা আপনার ড্যাশবোর্ডে খোলে।",
            "কখন টাকা ফেরত পাওয়া যায়, রিফান্ড নীতিতে লেখা আছে। টাকা দেওয়ার আগে একবার পড়ে নিন।",
          ],
        },
        {
          heading: "কোর্সের ভিডিও আর লেখা",
          paragraphs: [
            "ভিডিও, লেখা, কুইজ আর কোর্সের বাকি সবকিছুর মালিক Shikhi.AI আর এর ট্রেইনাররা। নিজের শেখার জন্য ব্যবহার করবেন। রেকর্ড করা, কপি করা, ডাউনলোড করা, অন্য কোথাও আপলোড করা বা বিক্রি করা যাবে না। যে ওয়ার্কশিটে ডাউনলোড বাটন আছে, সেটা নিজের কাজের জন্য নামাতে পারবেন।",
            "ভিডিও চলার সময় তার ওপর আপনার নাম আর ইমেইল দেখা যায়। তাই কোনো কপি ছড়ালে বোঝা যায় সেটা কোন অ্যাকাউন্টের।",
          ],
        },
        {
          heading: "সাইটের ঠিক ব্যবহার",
          paragraphs: [
            "ভিডিওর সুরক্ষা ভাঙা, সাইটে বাড়তি চাপ দেওয়া বা অন্য শিক্ষার্থীর তথ্যে ঢোকার চেষ্টা করবেন না। মানুষের দেখার গতির চেয়ে অনেক দ্রুত ভিডিও টানলে প্লেয়ার থেমে যায়, আর আমরা খবর পাই। নিয়ম ভাঙলে আমরা অ্যাকাউন্ট বন্ধ করতে পারি।",
          ],
        },
        {
          heading: "পরিবর্তন",
          paragraphs: [
            "কোর্স আর সাইট আমরা সময়ে সময়ে বদলাতে বা আরও ভালো করতে পারি। শর্তে বড় কোনো পরিবর্তন হলে এই সাইটেই জানাব।",
          ],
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
            "Your name and email, and your password as a one-way hash: nobody can read it, not even we.",
            "Your enrollments and orders, your progress, and what you send in the lessons: quiz answers, exercises, assignments, notes, questions, bookings and course requests.",
            "We do not ask for a card or bank number anywhere on this site.",
          ],
        },
        {
          heading: "Logins and devices",
          paragraphs: [
            "For every login we keep the time, the IP address and the kind of browser. That is how two devices at a time works, and how you can see and log out your devices in your profile.",
            "We also remember up to ten browsers you have used. When the account is opened in a browser it has not used before, we note it, and when the site is able to send email you get a message about it.",
          ],
        },
        {
          heading: "Watching videos",
          paragraphs: [
            "Your name and email are shown lightly over the video while you watch.",
            "To let a video play in one place at a time we note which account opens which video, when, and from which IP address. These notes are deleted about a day later. Only when a video is fetched much faster than anyone can watch it does a warning stay in our security log.",
          ],
        },
        {
          heading: "What we use it for",
          paragraphs: [
            "To run your account, show your progress, confirm payments, give certificates, protect the courses and send you messages about your account. We do not sell your data, and there is no advertising or outside tracking on this site.",
            "The owner and the admins of the site can see your data when they need it to run the courses. Other students cannot.",
          ],
        },
        {
          heading: "Cookies",
          paragraphs: [
            "One cookie keeps you logged in, one remembers your language, and one recognises a browser you have used before. Admins with two-step login get one more for a few minutes. There are no advertising cookies.",
          ],
        },
        {
          heading: "Backups",
          paragraphs: [
            "A backup of the site is always encrypted, and only someone who knows the backup password can open it. We keep at most fourteen; older ones are deleted. So something you had removed can stay in an old backup for a while.",
          ],
        },
        {
          heading: "Your choices",
          paragraphs: [
            "You can change your name and password in your profile. You can ask us to correct or delete the data of your account.",
            "A certificate can be seen by anyone who has its code: the name, the course and the date.",
          ],
        },
      ],
    },
    bn: {
      title: "গোপনীয়তা নীতি",
      intro: "আপনার কোন তথ্য আমরা রাখি, কেন রাখি, আর কে দেখতে পায়।",
      sections: [
        {
          heading: "যা যা রাখি",
          paragraphs: [
            "আপনার নাম আর ইমেইল। পাসওয়ার্ড রাখি এমনভাবে বদলে, যা থেকে আসলটা কেউ পড়তে পারে না, আমরাও না।",
            "আপনার ভর্তি আর অর্ডার, কতটা এগিয়েছেন, আর পাঠে যা যা দেন: কুইজের উত্তর, অনুশীলন, অ্যাসাইনমেন্ট, নোট, প্রশ্ন, লাইভ ক্লাসের আসন আর কোর্সের অনুরোধ।",
            "এই সাইটের কোথাও আমরা কার্ড বা ব্যাংকের নম্বর চাই না।",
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
          heading: "ভিডিও দেখা",
          paragraphs: [
            "ভিডিও চলার সময় তার ওপর হালকা করে আপনার নাম আর ইমেইল দেখা যায়।",
            "একসময়ে এক জায়গায় ভিডিও চালানোর জন্য আমরা লিখে রাখি কোন অ্যাকাউন্ট কোন ভিডিও কখন আর কোন আইপি থেকে খুলল। প্রায় এক দিন পরে এই লেখাগুলো মুছে যায়। কেউ মানুষের দেখার গতির চেয়ে অনেক দ্রুত ভিডিও টানলে শুধু তখনই একটা সতর্কবার্তা আমাদের নিরাপত্তার খাতায় থেকে যায়।",
          ],
        },
        {
          heading: "কী কাজে লাগে",
          paragraphs: [
            "অ্যাকাউন্ট চালাতে, আপনার অগ্রগতি দেখাতে, পেমেন্ট মিলিয়ে নিতে, সার্টিফিকেট দিতে, কোর্স সুরক্ষিত রাখতে আর অ্যাকাউন্টের দরকারি খবর জানাতে। আপনার তথ্য আমরা বিক্রি করি না। এই সাইটে বিজ্ঞাপন বা বাইরের কোনো ট্র্যাকার নেই।",
            "কোর্স চালানোর দরকারে সাইটের মালিক আর অ্যাডমিনরা আপনার তথ্য দেখতে পারেন। অন্য শিক্ষার্থীরা পারে না।",
          ],
        },
        {
          heading: "কুকি",
          paragraphs: [
            "একটা কুকি আপনাকে লগইন রাখে, একটা ভাষা মনে রাখে, আর একটা আপনার আগের ব্যবহার করা ব্রাউজারটা চিনে নেয়। দুই ধাপের লগইন চালু থাকলে অ্যাডমিনদের জন্য কয়েক মিনিটের আরেকটা থাকে। বিজ্ঞাপনের কোনো কুকি নেই।",
          ],
        },
        {
          heading: "ব্যাকআপ",
          paragraphs: [
            "সাইটের ব্যাকআপ সবসময় এনক্রিপ্ট করা থাকে। ব্যাকআপের পাসওয়ার্ড যিনি জানেন, শুধু তিনিই সেটা খুলতে পারেন। সর্বোচ্চ চৌদ্দটা ব্যাকআপ থাকে, তার চেয়ে পুরোনোগুলো মুছে যায়। তাই মুছে ফেলা কোনো তথ্য পুরোনো ব্যাকআপে কিছুদিন থেকে যেতে পারে।",
          ],
        },
        {
          heading: "আপনার হাতে যা আছে",
          paragraphs: [
            "নাম আর পাসওয়ার্ড প্রোফাইল থেকেই বদলাতে পারবেন। অ্যাকাউন্টের তথ্য ঠিক করতে বা মুছে ফেলতে আমাদের বলতে পারেন।",
            "সার্টিফিকেটের কোড যার কাছে আছে, সে নাম, কোর্স আর তারিখ দেখতে পারে।",
          ],
        },
      ],
    },
  },
  refund: {
    en: {
      title: "Refund policy",
      intro: "How refunds work for paid courses.",
      sections: [
        {
          heading: "Free courses",
          paragraphs: [
            "Free courses cost nothing, so there is nothing to refund.",
          ],
        },
        {
          heading: "Paid courses",
          paragraphs: [
            "If a paid course is not what you expected or you have a problem opening it, contact us within 7 days of your enrollment and we will review your request. Requests are judged case by case, for example on how much of the course was used.",
            "Approved refunds are returned through the same payment method you used.",
          ],
        },
        {
          heading: "When a course does not open",
          paragraphs: [
            "If you paid but the course did not open in your dashboard, tell us and we will fix it or refund you.",
          ],
        },
      ],
    },
    bn: {
      title: "রিফান্ড নীতি",
      intro: "পেইড কোর্সে টাকা ফেরতের নিয়ম।",
      sections: [
        {
          heading: "ফ্রি কোর্স",
          paragraphs: [
            "ফ্রি কোর্সে কোনো টাকা লাগে না, তাই ফেরতের প্রশ্নও নেই।",
          ],
        },
        {
          heading: "পেইড কোর্স",
          paragraphs: [
            "কোর্সটা যেমন ভেবেছিলেন তেমন না হলে, বা খুলতে সমস্যা হলে, ভর্তির ৭ দিনের মধ্যে আমাদের জানান। আমরা আপনার অনুরোধ দেখব। প্রতিটা অনুরোধ আলাদা করে দেখা হয়, যেমন কোর্সের কতটা ব্যবহার করা হয়েছে।",
            "ফেরত মঞ্জুর হলে যে মাধ্যমে টাকা দিয়েছিলেন, সেই মাধ্যমেই ফেরত যাবে।",
          ],
        },
        {
          heading: "কোর্স না খুললে",
          paragraphs: [
            "টাকা দেওয়ার পরও কোর্সটা ড্যাশবোর্ডে না খুললে আমাদের জানান। আমরা ঠিক করে দেব, নয়তো টাকা ফেরত দেব।",
          ],
        },
      ],
    },
  },
};
