-- The live course was created with the demo trainer. Put the real one in its place, and only there:
-- whatever the owner has typed in themselves stays.
UPDATE "Course"
SET "instructorName" = 'সোহানুর রহমান',
    "instructorTitle" = 'রিসার্চার ও টেকনিক্যাল অ্যানালিস্ট, দ্য ডিসেন্ট',
    "instructorBio" = E'তথ্য যাচাই, ডেটা আর সফটওয়্যার বানানো, এই তিনটা নিয়েই আমার রোজকার কাজ। ২০টার বেশি রিসার্চ প্রজেক্টে কাজ করেছি। Nexus ERP আর FileDeck নিজে বানিয়েছি।\n\nক্লাসে সেই অভিজ্ঞতা থেকেই দেখাব, এআই কোথায় কাজ বাঁচায় আর কোথায় ভুল করে।'
WHERE "kind" = 'LIVE' AND "instructorName" = 'একাডেমি ট্রেইনার';
