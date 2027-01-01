import type { Lang } from "@/lib/i18n";

// "Whatever you do": for each profession, what lies on the desk, what to tell the AI, and what
// comes back. The results are written in advance and the page says so. Kept apart from the UI
// dictionary because the pieces only make sense side by side.

export type JobResult =
  /** Questions that open to their answer. */
  | { kind: "quiz"; items: [question: string, answer: string][] }
  | { kind: "points"; items: [label: string, text: string][] }
  | { kind: "letter"; subject: string; body: string[] }
  /** `share` runs from 0 to 1. */
  | { kind: "levels"; items: [label: string, word: string, share: number][] }
  /** Subjects against the week; days count from Saturday (0) to Friday (6). */
  | { kind: "week"; signs: string[]; items: [subject: string, days: number[]][] }
  | { kind: "doses"; times: [time: string, text: string, on: boolean][]; lines: string[] }
  | { kind: "chat"; asks: string; reply: string[] };

export type Job = {
  name: string;
  /** What lies on the desk, untidy. */
  raw: string[];
  ask: string;
  title: string;
  result: JobResult;
  /** What stays with the person. */
  yours: string;
};

/** In the order of the drawings in ProfessionArt. */
export const JOBS: Record<Lang, Job[]> = {
  bn: [
    {
      name: "শিক্ষার্থী",
      raw: ["সালোকসংশ্লেষণ = গাছের খাবার বানানো", "লাগে: আলো, পানি, কার্বন ডাই-অক্সাইড", "আলো ধরে ক্লোরোফিল, বের হয় অক্সিজেন"],
      ask: "এই নোট থেকে আমার পরীক্ষা নাও। আগে প্রশ্ন, পরে উত্তর।",
      title: "নোট হয়ে গেল পরীক্ষা",
      result: {
        kind: "quiz",
        items: [
          ["খাবার বানাতে গাছের কী কী লাগে?", "আলো, পানি আর কার্বন ডাই-অক্সাইড।"],
          ["আলো ধরার কাজটা কে করে?", "পাতার ক্লোরোফিল।"],
          ["কাজ শেষে কী বের হয়?", "অক্সিজেন।"],
        ],
      },
      yours: "বইয়ের সাথে মিলিয়ে নেওয়া",
    },
    {
      name: "চাকরিজীবী",
      raw: ["রাকিব: মিটিংটা কি সোমবারই থাকছে?", "নীলা: সোমবার হল খালি নেই, মঙ্গলবার করি", "বস: ঠিক আছে, বেলা ১১টা। বাজেটের শিট কে দেবে?", "নীলা: শিটটা আপনার কাছে, রবিবারের মধ্যে লাগবে"],
      ask: "পুরো মেইলটা পড়ে বলো, কী ঠিক হলো আর আমাকে কী করতে হবে।",
      title: "চারটা মেইল, তিন লাইন",
      result: {
        kind: "points",
        items: [
          ["ঠিক হলো", "মিটিং মঙ্গলবার, বেলা ১১টায়"],
          ["আপনার কাজ", "বাজেটের শিট পাঠানো"],
          ["শেষ সময়", "রবিবার"],
        ],
      },
      yours: "দিন আর সময়টা মূল মেইলে একবার দেখা",
    },
    {
      name: "সরকারি কর্মকর্তা",
      raw: ["বৃষ্টিতে মাঠে পানি জমেছে", "সোমবারের খেলা হচ্ছে না", "নতুন দিন বৃহস্পতিবার, সকাল ১০টা", "সব স্কুলকে জানাতে হবে"],
      ask: "এই কথাগুলো দিয়ে দাপ্তরিক ভাষায় একটা নোটিশ লেখো।",
      title: "টুকরো কথা থেকে নোটিশ",
      result: {
        kind: "letter",
        subject: "ক্রীড়া প্রতিযোগিতার তারিখ পরিবর্তন",
        body: [
          "বৃষ্টির কারণে মাঠে পানি জমে থাকায় সোমবারের ক্রীড়া প্রতিযোগিতা স্থগিত করা হলো।",
          "প্রতিযোগিতা আগামী বৃহস্পতিবার সকাল ১০টায় অনুষ্ঠিত হবে। সকল বিদ্যালয়কে বিষয়টি জানানো হলো।",
        ],
      },
      yours: "তারিখ, স্মারক নম্বর আর সই",
    },
    {
      name: "ব্যাংকার",
      raw: ["মুদি দোকান, ৫ লাখ টাকা ঋণ চায়", "ট্রেড লাইসেন্স ২ মাস আগে শেষ", "বিক্রি মাসে ৩ লাখ বলছে, কাগজ নেই", "আগের ঋণ সময়মতো শোধ"],
      ask: "আবেদনটা দেখে ঝুঁকিগুলো বড় থেকে ছোট সাজাও।",
      title: "কোথায় ঝুঁকি, এক নজরে",
      result: {
        kind: "levels",
        items: [
          ["লাইসেন্সের মেয়াদ নেই", "বেশি", 0.95],
          ["বিক্রির কোনো কাগজ নেই", "বেশি", 0.8],
          ["আগের ঋণ শোধের রেকর্ড", "কম", 0.2],
        ],
      },
      yours: "কাগজ যাচাই আর শেষ সিদ্ধান্ত",
    },
    {
      name: "বিসিএস প্রার্থী",
      raw: ["চাকরির পর দিনে ২ ঘণ্টা সময় পাই", "ইংরেজিতে দুর্বল", "গণিত দেখলেই ভয় লাগে", "শুক্রবার একটু হালকা চাই"],
      ask: "আমার সময় আর দুর্বলতা ধরে এক সপ্তাহের রুটিন বানাও।",
      title: "আপনার মাপের রুটিন",
      result: {
        kind: "week",
        signs: ["শ", "র", "সো", "ম", "বু", "বৃ", "শু"],
        items: [
          ["ইংরেজি", [0, 2, 4, 5]],
          ["গণিত", [1, 3, 5]],
          ["সাধারণ জ্ঞান", [1, 2, 4]],
          ["বাংলা", [0, 3]],
          ["রিভিশন", [6]],
        ],
      },
      yours: "রোজ বসা, এটা এআই পারবে না",
    },
    {
      name: "ডাক্তার",
      raw: ["ট্যাব ১+০+১, খাবারের পর, ৭ দিন", "পানি বেশি", "৩ দিনে না কমলে আবার আসবে"],
      ask: "রোগী যেন একবার দেখেই বোঝে, এমন সহজ করে লিখে দাও।",
      title: "রোগীর হাতে সহজ নির্দেশনা",
      result: {
        kind: "doses",
        times: [
          ["সকাল", "১টা", true],
          ["দুপুর", "নেই", false],
          ["রাত", "১টা", true],
        ],
        lines: ["খাবার খেয়ে তারপর ওষুধ, টানা ৭ দিন।", "পানি বেশি করে খাবেন।", "৩ দিনে না কমলে আবার দেখাতে আসবেন।"],
      },
      yours: "রোগীকে দেওয়ার আগে মিলিয়ে দেখা",
    },
    {
      name: "গবেষক",
      raw: ["পেপার ১: অনলাইন ক্লাসে উপস্থিতি বেড়েছে, শহরের কলেজ", "পেপার ২: উপস্থিতি বেড়েছে, কিন্তু নম্বর বাড়েনি", "পেপার ৩: উপস্থিতি আর নম্বর দুটোই বেড়েছে, ছোট ক্লাস"],
      ask: "তিনটা পেপার পাশাপাশি রাখো। কোথায় মেলে, কোথায় মেলে না?",
      title: "তিন পেপার, এক ছবি",
      result: {
        kind: "points",
        items: [
          ["সবাই একমত", "অনলাইন ক্লাসে উপস্থিতি বাড়ে"],
          ["যেখানে মেলে না", "নম্বর বাড়ে কি না। ছোট ক্লাসে বেড়েছে"],
          ["যা কেউ দেখেনি", "গ্রামের কলেজে কী হয়"],
        ],
      },
      yours: "মূল পেপার খুলে পড়া",
    },
    {
      name: "উদ্যোক্তা",
      raw: ["সুতি শাড়ি, ১,২০০ টাকা", "ঢাকার বাইরে ডেলিভারি ১৩০ টাকা", "প্রথম ধোয়ায় হালকা রং ছাড়ে"],
      ask: "কাস্টমারের মেসেজের উত্তর দাও। যা সত্যি, শুধু তাই বলবে।",
      title: "কাস্টমারের উত্তর রেডি",
      result: {
        kind: "chat",
        asks: "আপু শাড়িটার দাম কত? রং উঠবে না তো? সিলেটে দেন?",
        reply: ["দাম ১,২০০ টাকা। সিলেটে ডেলিভারি আরও ১৩০ টাকা।", "প্রথম ধোয়ায় হালকা রং ছাড়তে পারে, তাই প্রথমবার আলাদা ধোবেন।", "অর্ডার করতে নাম, ঠিকানা আর ফোন নম্বর দিন।"],
      },
      yours: "দাম আর স্টক ঠিক আছে কি না দেখা",
    },
  ],
  en: [
    {
      name: "Student",
      raw: ["Photosynthesis = how a plant makes food", "Needs: light, water, carbon dioxide", "Chlorophyll catches light, oxygen comes out"],
      ask: "Test me on these notes. Question first, answer after.",
      title: "Notes turned into a test",
      result: {
        kind: "quiz",
        items: [
          ["What does a plant need to make food?", "Light, water and carbon dioxide."],
          ["What catches the light?", "Chlorophyll in the leaves."],
          ["What comes out at the end?", "Oxygen."],
        ],
      },
      yours: "checking it against the book",
    },
    {
      name: "Office worker",
      raw: ["Rakib: is the meeting still on Monday?", "Nila: no room on Monday, let's do Tuesday", "Boss: fine, 11 am. Who has the budget sheet?", "Nila: you have it, we need it by Sunday"],
      ask: "Read the whole thread. What was decided, and what do I have to do?",
      title: "Four emails, three lines",
      result: {
        kind: "points",
        items: [
          ["Decided", "Meeting on Tuesday at 11 am"],
          ["Your part", "Send the budget sheet"],
          ["Due", "Sunday"],
        ],
      },
      yours: "a quick look at the date in the real email",
    },
    {
      name: "Civil servant",
      raw: ["Field is under water after the rain", "Monday's games are off", "New day: Thursday, 10 am", "All schools must be told"],
      ask: "Turn these points into a notice in official language.",
      title: "Loose points, one notice",
      result: {
        kind: "letter",
        subject: "Change of date for the sports competition",
        body: [
          "As the field is waterlogged after heavy rain, the sports competition planned for Monday is postponed.",
          "It will be held on Thursday at 10 am. All schools are hereby informed.",
        ],
      },
      yours: "the date, the memo number and the signature",
    },
    {
      name: "Banker",
      raw: ["Grocery shop, wants a loan of 5 lakh", "Trade licence ran out 2 months ago", "Says sales are 3 lakh a month, no papers", "Earlier loan paid on time"],
      ask: "Look at the application and sort the risks, biggest first.",
      title: "The risks at a glance",
      result: {
        kind: "levels",
        items: [
          ["Licence has run out", "High", 0.95],
          ["No papers for the sales", "High", 0.8],
          ["Record on the earlier loan", "Low", 0.2],
        ],
      },
      yours: "checking the papers and the final decision",
    },
    {
      name: "BCS candidate",
      raw: ["2 hours a day after work", "Weak in English", "Scared of maths", "Want Fridays light"],
      ask: "Make me a one-week routine around my time and my weak spots.",
      title: "A routine that fits you",
      result: {
        kind: "week",
        signs: ["S", "S", "M", "T", "W", "T", "F"],
        items: [
          ["English", [0, 2, 4, 5]],
          ["Maths", [1, 3, 5]],
          ["General knowledge", [1, 2, 4]],
          ["Bangla", [0, 3]],
          ["Revision", [6]],
        ],
      },
      yours: "sitting down every day, AI can't do that",
    },
    {
      name: "Doctor",
      raw: ["Tab 1+0+1, after food, 7 days", "Plenty of water", "Come back if no better in 3 days"],
      ask: "Write it so simply that the patient gets it at one look.",
      title: "Clear steps for the patient",
      result: {
        kind: "doses",
        times: [
          ["Morning", "1", true],
          ["Noon", "None", false],
          ["Night", "1", true],
        ],
        lines: ["Eat first, then take the tablet, 7 days in a row.", "Drink plenty of water.", "If you are no better in 3 days, come back."],
      },
      yours: "checking it before the patient gets it",
    },
    {
      name: "Researcher",
      raw: ["Paper 1: attendance rose in online classes, city colleges", "Paper 2: attendance rose, marks did not", "Paper 3: attendance and marks both rose, small classes"],
      ask: "Put the three papers side by side. Where do they agree, and where not?",
      title: "Three papers, one picture",
      result: {
        kind: "points",
        items: [
          ["All agree", "Attendance goes up in online classes"],
          ["They differ", "Whether marks go up. They did in small classes"],
          ["Nobody looked", "What happens in village colleges"],
        ],
      },
      yours: "opening and reading the papers themselves",
    },
    {
      name: "Shop owner",
      raw: ["Cotton sari, 1,200 taka", "Delivery outside Dhaka 130 taka", "Bleeds a little colour in the first wash"],
      ask: "Answer this customer. Say only what is true.",
      title: "The reply is ready",
      result: {
        kind: "chat",
        asks: "How much is the sari? Will the colour run? Do you send to Sylhet?",
        reply: ["It is 1,200 taka. Delivery to Sylhet is 130 taka more.", "It may lose a little colour in the first wash, so wash it separately once.", "To order, send your name, address and phone number."],
      },
      yours: "checking the price and the stock",
    },
  ],
};
