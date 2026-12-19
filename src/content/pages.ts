import type { Lang } from "@/lib/i18n";

// Long-form text of the information pages. Kept apart from the UI dictionary because it is prose,
// not labels. The owner should read the legal pages (terms, privacy, refund) and adjust them to the
// real business before selling courses.

export type PageSection = { heading: string; paragraphs: string[] };
export type InfoPage = { title: string; intro: string; sections: PageSection[] };
export type PageKey = "about" | "terms" | "privacy" | "refund";

export const PAGES: Record<PageKey, Record<Lang, InfoPage>> = {
  about: {
    en: {
      title: "About Shikhi.AI",
      intro: "Shikhi.AI teaches practical skills step by step, with a real trainer by your side.",
      sections: [
        {
          heading: "How we teach",
          paragraphs: [
            "Every course is built from short, structured video lessons. After a lesson you can check your understanding with a quiz, so you know what you have learned before moving on.",
            "Courses also include live sessions: you book a seat, join the call at the scheduled time and ask your trainer directly.",
          ],
        },
        {
          heading: "Learn at your own pace",
          paragraphs: [
            "Lessons are available on your phone, tablet or computer. The platform remembers where you stopped, so you can continue any time.",
            "When you finish every lesson of a course you receive a certificate with a code that anyone can verify.",
          ],
        },
        {
          heading: "Your videos stay protected",
          paragraphs: [
            "Course videos are protected and can only be watched on this site, by students who are enrolled in the course.",
          ],
        },
      ],
    },
    bn: {
      title: "একাডেমি সম্পর্কে",
      intro: "একাডেমি হাতে-কলমে দক্ষতা শেখায় ধাপে ধাপে, পাশে একজন বাস্তব ট্রেইনারসহ।",
      sections: [
        {
          heading: "আমরা কীভাবে শেখাই",
          paragraphs: [
            "প্রতিটি কোর্স ছোট ছোট গোছানো ভিডিও পাঠ দিয়ে তৈরি। পাঠ শেষে কুইজ দিয়ে নিজের বোঝা যাচাই করতে পারেন, ফলে পরের পাঠে যাওয়ার আগেই জানতে পারেন কী শিখেছেন।",
            "কোর্সে লাইভ সেশনও থাকে: সিট বুক করুন, নির্ধারিত সময়ে কলে যোগ দিন এবং ট্রেইনারকে সরাসরি প্রশ্ন করুন।",
          ],
        },
        {
          heading: "নিজের গতিতে শিখুন",
          paragraphs: [
            "পাঠগুলো ফোন, ট্যাবলেট বা কম্পিউটার, সবকিছুতেই পাবেন। কোথায় থেমেছিলেন প্ল্যাটফর্ম তা মনে রাখে, তাই যখন খুশি আবার শুরু করতে পারেন।",
            "কোর্সের সব পাঠ শেষ করলে পাবেন সার্টিফিকেট, সাথে এমন একটি কোড যা যে কেউ যাচাই করতে পারে।",
          ],
        },
        {
          heading: "আপনার ভিডিও সুরক্ষিত",
          paragraphs: ["কোর্সের ভিডিও সুরক্ষিত; শুধু এই সাইটে এবং কোর্সে ভর্তি থাকা শিক্ষার্থীরাই দেখতে পারেন।"],
        },
      ],
    },
  },
  terms: {
    en: {
      title: "Terms of use",
      intro: "By creating an account or enrolling in a course you agree to these terms.",
      sections: [
        {
          heading: "Your account",
          paragraphs: [
            "You are responsible for keeping your password private. An account is for one person; sharing your login with others is not allowed.",
          ],
        },
        {
          heading: "Course content",
          paragraphs: [
            "All videos, quizzes and course material are owned by Shikhi.AI and its trainers. You may use them for your own learning only. Recording, copying, downloading, re-uploading or selling the content is not allowed.",
          ],
        },
        {
          heading: "Fair use of the platform",
          paragraphs: [
            "Do not try to bypass the video protection, overload the service or access other students' data. We may suspend an account that breaks these rules.",
          ],
        },
        {
          heading: "Changes",
          paragraphs: [
            "We may improve or change courses and the platform from time to time. If these terms change in an important way, we will tell you on this site.",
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
          paragraphs: ["পাসওয়ার্ড গোপন রাখার দায়িত্ব আপনার। একটি অ্যাকাউন্ট একজনের জন্য; লগইন অন্যকে শেয়ার করা যাবে না।"],
        },
        {
          heading: "কোর্সের কনটেন্ট",
          paragraphs: [
            "সব ভিডিও, কুইজ ও কোর্স সামগ্রীর মালিক একাডেমি ও এর ট্রেইনাররা। শুধু নিজের শেখার জন্য এগুলো ব্যবহার করা যাবে। কনটেন্ট রেকর্ড, কপি, ডাউনলোড, আবার আপলোড বা বিক্রি করা নিষেধ।",
          ],
        },
        {
          heading: "প্ল্যাটফর্মের সঠিক ব্যবহার",
          paragraphs: [
            "ভিডিও সুরক্ষা এড়ানোর চেষ্টা, সার্ভিসে অতিরিক্ত চাপ দেওয়া বা অন্য শিক্ষার্থীর তথ্যে ঢোকার চেষ্টা করা যাবে না। এসব নিয়ম ভাঙলে অ্যাকাউন্ট স্থগিত করা হতে পারে।",
          ],
        },
        {
          heading: "পরিবর্তন",
          paragraphs: ["সময়ে সময়ে আমরা কোর্স ও প্ল্যাটফর্ম উন্নত বা পরিবর্তন করতে পারি। শর্তে গুরুত্বপূর্ণ পরিবর্তন হলে এই সাইটেই জানানো হবে।"],
        },
      ],
    },
  },
  privacy: {
    en: {
      title: "Privacy policy",
      intro: "What we collect, why, and how we protect it.",
      sections: [
        {
          heading: "What we collect",
          paragraphs: [
            "Your name and email address, a password (stored only as a one-way hash, never in readable form), your enrollments, your lesson progress and quiz results, and your live-session bookings.",
          ],
        },
        {
          heading: "How we use it",
          paragraphs: [
            "To run your account, show your progress, confirm payments, issue certificates and, when needed, send you important messages about your account. We do not sell your data.",
          ],
        },
        {
          heading: "Cookies",
          paragraphs: [
            "We use a sign-in cookie and a language cookie. They are needed for the site to work. We do not use advertising cookies.",
          ],
        },
        {
          heading: "Video watermark",
          paragraphs: ["While you watch a lesson, your email address is shown faintly over the video. This helps protect the course content."],
        },
        {
          heading: "Your choices",
          paragraphs: ["You can ask us to correct or delete your account data. Certificates are public by code only: anyone with the code can see the holder name, course and date."],
        },
      ],
    },
    bn: {
      title: "গোপনীয়তা নীতি",
      intro: "আমরা কী সংগ্রহ করি, কেন করি এবং কীভাবে সুরক্ষিত রাখি।",
      sections: [
        {
          heading: "আমরা কী সংগ্রহ করি",
          paragraphs: [
            "আপনার নাম ও ইমেইল, পাসওয়ার্ড (শুধু একমুখী হ্যাশ হিসেবে, পড়ার মতো আকারে কখনোই নয়), ভর্তি হওয়া কোর্স, পাঠের অগ্রগতি, কুইজের ফলাফল এবং লাইভ সেশনের বুকিং।",
          ],
        },
        {
          heading: "কীভাবে ব্যবহার করি",
          paragraphs: [
            "আপনার অ্যাকাউন্ট চালাতে, অগ্রগতি দেখাতে, পেমেন্ট নিশ্চিত করতে, সার্টিফিকেট দিতে এবং দরকার হলে অ্যাকাউন্ট সংক্রান্ত গুরুত্বপূর্ণ বার্তা পাঠাতে। আপনার তথ্য আমরা বিক্রি করি না।",
          ],
        },
        {
          heading: "কুকি",
          paragraphs: ["আমরা একটি সাইন-ইন কুকি ও একটি ভাষার কুকি ব্যবহার করি। সাইট চালাতে এগুলো দরকার। বিজ্ঞাপনের কুকি আমরা ব্যবহার করি না।"],
        },
        {
          heading: "ভিডিওতে ওয়াটারমার্ক",
          paragraphs: ["পাঠ দেখার সময় ভিডিওর ওপর হালকাভাবে আপনার ইমেইল ঠিকানা দেখা যায়। এতে কোর্সের কনটেন্ট সুরক্ষিত থাকে।"],
        },
        {
          heading: "আপনার সিদ্ধান্ত",
          paragraphs: ["অ্যাকাউন্টের তথ্য সংশোধন বা মুছে ফেলতে আমাদের অনুরোধ করতে পারেন। সার্টিফিকেট শুধু কোড দিয়ে দেখা যায়: কোড থাকলে যে কেউ প্রাপকের নাম, কোর্স ও তারিখ দেখতে পারবে।"],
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
          paragraphs: ["Free courses cost nothing, so there is nothing to refund."],
        },
        {
          heading: "Paid courses",
          paragraphs: [
            "If a paid course is not what you expected or you have a problem accessing it, contact us within 7 days of your enrollment and we will review your request. Requests are judged case by case, for example on how much of the course was used.",
            "Approved refunds are returned through the same payment method you used.",
          ],
        },
        {
          heading: "Access problems",
          paragraphs: ["If you paid but the course did not open in your dashboard, tell us and we will fix it or refund you."],
        },
      ],
    },
    bn: {
      title: "রিফান্ড নীতি",
      intro: "পেইড কোর্সের ক্ষেত্রে রিফান্ড কীভাবে কাজ করে।",
      sections: [
        {
          heading: "ফ্রি কোর্স",
          paragraphs: ["ফ্রি কোর্সে কোনো টাকা লাগে না, তাই রিফান্ডের প্রশ্ন নেই।"],
        },
        {
          heading: "পেইড কোর্স",
          paragraphs: [
            "পেইড কোর্স আপনার প্রত্যাশার মতো না হলে বা খুলতে সমস্যা হলে ভর্তির ৭ দিনের মধ্যে আমাদের জানান, আমরা আপনার অনুরোধ পর্যালোচনা করব। প্রতিটি অনুরোধ আলাদাভাবে বিচার করা হয়, যেমন কোর্সের কতটা অংশ ব্যবহার করা হয়েছে।",
            "অনুমোদিত রিফান্ড আপনার ব্যবহৃত পেমেন্ট মাধ্যমেই ফেরত দেওয়া হয়।",
          ],
        },
        {
          heading: "অ্যাক্সেসে সমস্যা",
          paragraphs: ["টাকা দেওয়ার পরও কোর্স ড্যাশবোর্ডে না খুললে আমাদের জানান; আমরা ঠিক করে দেব অথবা রিফান্ড করব।"],
        },
      ],
    },
  },
};
