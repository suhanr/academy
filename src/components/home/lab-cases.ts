import type { Lang } from "@/lib/i18n";

// The "try it yourself" lab: one request, four parts to add, and the answer that each part changes.
// The answers are written in advance and the page says so. Kept apart from the UI dictionary
// because the pieces only make sense side by side.

export const LAB_PARTS = ["role", "ctx", "task", "fmt"] as const;
export type LabPart = (typeof LAB_PARTS)[number];
export type LabCase = {
  tab: string;
  ask: string;
  parts: Record<LabPart, string>;
  /** Opening line without and with the role. */
  lead: [string, string];
  /** The answer while the task is still unknown, without and with the context. */
  general: [string, string];
  /** Point, then its text without and with the context. */
  items: [string, string, string][];
};

export type LabAnswer = { lead: string; list: boolean; lines: (readonly [string, string])[] };

/** Every part changes its own share: the role the opening, the context the facts, the task the points, the format the shape. */
export function labAnswer(c: LabCase, on: Partial<Record<LabPart, boolean>>): LabAnswer {
  const ctx = on.ctx ? 1 : 0;
  const lines = on.task
    ? c.items.map((i) => [i[0], i[1 + ctx]] as const)
    : c.general[ctx].split(/(?<=[।.?!])\s+/).map((text) => ["", text] as const);
  return { lead: c.lead[on.role ? 1 : 0], list: !!on.fmt, lines };
}

export const LAB_CASES: Record<Lang, LabCase[]> = {
  bn: [
    {
      tab: "চাকরিজীবী",
      ask: "বসকে একটা ইমেইল লিখে দাও।",
      parts: {
        role: "আমি হিসাব বিভাগের জুনিয়র, আমার হয়ে লিখুন",
        ctx: "মাসের রিপোর্ট দুই দিন দেরি হবে, ব্যাংকের কাগজ আসেনি",
        task: "দেরির কারণ জানিয়ে নতুন তারিখ চান",
        fmt: "তিন লাইনে, ভদ্র কিন্তু সরাসরি",
      },
      lead: ["মহোদয়, আশা করি আপনি ভালো আছেন।", "স্যার, হিসাব বিভাগ থেকে লিখছি।"],
      general: [
        "একটি বিষয়ে আপনার দৃষ্টি আকর্ষণ করছি। বিষয়টি গুরুত্বপূর্ণ। আপনার সদয় সহযোগিতা কামনা করছি।",
        "মাসের রিপোর্ট ও ব্যাংকের কাগজ নিয়ে লিখছি। কাজ চলছে। শিগগিরই বিস্তারিত জানাব।",
      ],
      items: [
        ["বিষয়", "একটা কাজ সময়মতো শেষ হচ্ছে না।", "মাসের রিপোর্টটা দুই দিন পরে দিতে পারব।"],
        ["কারণ", "কিছু কারণে দেরি হচ্ছে।", "ব্যাংকের কাগজ এখনো আসেনি, আজ আবার তাগাদা দিয়েছি।"],
        ["অনুরোধ", "নতুন একটা তারিখ দিলে ভালো হয়।", "বৃহস্পতিবার দুপুরে জমা দিলে কি চলবে?"],
      ],
    },
    {
      tab: "ব্যাংকার",
      ask: "একটা ঋণের আবেদন দেখে দাও।",
      parts: {
        role: "আপনি একজন অভিজ্ঞ ক্রেডিট অফিসার",
        ctx: "ছোট মুদি দোকান, ৫ লাখ টাকা চায়",
        task: "সবচেয়ে বড় তিনটা ঝুঁকি বের করুন",
        fmt: "তিনটা পয়েন্টে, সহজ বাংলায়",
      },
      lead: ["ঋণ একটি গুরুত্বপূর্ণ আর্থিক সিদ্ধান্ত।", "আগে দেখব, টাকাটা ফেরত আসবে কোথা থেকে।"],
      general: [
        "ঋণ দেওয়ার আগে নানা দিক বিবেচনা করা জরুরি। সুবিধা আছে, অসুবিধাও আছে। প্রয়োজনে বিশেষজ্ঞের পরামর্শ নিন।",
        "মুদি দোকানের জন্য ৫ লাখ টাকা। দোকানের অবস্থান, মালামাল, বিক্রি, মালিকের অভিজ্ঞতা, সবই দেখার বিষয়।",
      ],
      items: [
        ["বিক্রি", "আয় কম-বেশি হতে পারে।", "বিক্রি মৌসুমি: ঈদের আগে বেশি, পরে কম।"],
        ["জামানত", "জামানত যথেষ্ট না-ও হতে পারে।", "জামানত দোকানের মালামাল, যার দাম দ্রুত কমে।"],
        ["বাকির খাতা", "অন্য দেনা থাকতে পারে।", "পাড়ার ক্রেতার বাকি আটকে গেলে কিস্তিও আটকাবে।"],
      ],
    },
    {
      tab: "শিক্ষার্থী",
      ask: "পরীক্ষার জন্য সাহায্য করো।",
      parts: {
        role: "আপনি একজন ধৈর্যশীল ইতিহাসের শিক্ষক",
        ctx: "এইচএসসি, বিষয় ফরাসি বিপ্লব, হাতে দুই দিন",
        task: "নিজেকে যাচাই করার তিনটা প্রশ্ন দিন",
        fmt: "সহজ থেকে কঠিন, উত্তর এখনই না",
      },
      lead: ["পরীক্ষার প্রস্তুতি খুবই গুরুত্বপূর্ণ।", "চলো, আগে দেখি তুমি কোথায় আটকাচ্ছ।"],
      general: [
        "নিয়মিত পড়াশোনা করুন। পর্যাপ্ত ঘুমান। একটি রুটিন মেনে চলুন।",
        "ফরাসি বিপ্লব শুরু হয় ১৭৮৯ সালে। এর পেছনে নানা কারণ ছিল। দুই দিনে পুরো অধ্যায় একবার পড়ে ফেলুন।",
      ],
      items: [
        ["সহজ", "অধ্যায়ের মূল ঘটনা কী?", "বাস্তিল দুর্গের পতন কত সালে?"],
        ["মাঝারি", "ঘটনার কারণ কী কী?", "রুটির দাম কীভাবে বিপ্লবে ভূমিকা রেখেছিল?"],
        ["কঠিন", "ফলাফল কি ভালো ছিল?", "বিপ্লব কি সাধারণ মানুষের জীবন সত্যিই বদলেছিল? যুক্তি দাও।"],
      ],
    },
  ],
  en: [
    {
      tab: "Office worker",
      ask: "Write an email to my boss.",
      parts: {
        role: "I am a junior in accounts, write it for me",
        ctx: "The monthly report will be two days late, the bank papers have not come",
        task: "Explain the delay and ask for a new date",
        fmt: "Three lines, polite but direct",
      },
      lead: ["Dear Sir or Madam, I hope you are well.", "Sir, I am writing from accounts."],
      general: [
        "I would like to draw your attention to a matter. It is an important one. Your kind cooperation is requested.",
        "This is about the monthly report and the bank papers. Work is going on. I will share details soon.",
      ],
      items: [
        ["Subject", "A piece of work will not be ready on time.", "The monthly report will be two days late."],
        ["Reason", "There are some reasons for the delay.", "The bank papers have not come yet, I reminded them again today."],
        ["Request", "A new date would help.", "May I hand it in on Thursday at noon?"],
      ],
    },
    {
      tab: "Banker",
      ask: "Look at a loan application.",
      parts: {
        role: "You are an experienced credit officer",
        ctx: "A small grocery shop, asking for 5 lakh taka",
        task: "Find the three biggest risks",
        fmt: "Three points, in plain words",
      },
      lead: ["A loan is an important financial decision.", "First I ask where the money to pay it back will come from."],
      general: [
        "Many things should be considered before giving a loan. There are advantages and disadvantages. Consult an expert if needed.",
        "Five lakh taka for a grocery shop. Location, stock, sales and the owner's experience all matter.",
      ],
      items: [
        ["Sales", "Income may go up and down.", "Sales are seasonal: high before Eid, low after."],
        ["Collateral", "The collateral may not be enough.", "The collateral is shop stock, and it loses value fast."],
        ["Credit book", "There may be other debts.", "If neighbours do not pay their tabs, the instalments stop too."],
      ],
    },
    {
      tab: "Student",
      ask: "Help me with my exam.",
      parts: {
        role: "You are a patient history teacher",
        ctx: "HSC, the French Revolution, two days left",
        task: "Give me three questions to test myself",
        fmt: "Easy to hard, no answers yet",
      },
      lead: ["Preparing for an exam is very important.", "Let us first see where you get stuck."],
      general: [
        "Study regularly. Get enough sleep. Follow a routine.",
        "The French Revolution began in 1789. It had many causes. Read the whole chapter once in the two days.",
      ],
      items: [
        ["Easy", "What is the main event of the chapter?", "In which year did the Bastille fall?"],
        ["Medium", "What were the causes?", "How did the price of bread play a part in the revolution?"],
        ["Hard", "Was the result good?", "Did the revolution really change the life of ordinary people? Give reasons."],
      ],
    },
  ],
};
