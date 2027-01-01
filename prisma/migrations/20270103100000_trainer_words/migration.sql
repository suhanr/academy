-- The trainer's new position and introduction. Each is changed only where it still holds what was
-- put there before, so anything the owner has typed in themselves stays.
UPDATE "Course"
SET "instructorTitle" = 'রিসার্চ & টেকনিক্যাল লিড'
WHERE "kind" = 'LIVE' AND "instructorTitle" = 'রিসার্চার ও টেকনিক্যাল অ্যানালিস্ট, দ্য ডিসেন্ট';

UPDATE "Course"
SET "instructorBio" = E'টেকনিক্যাল অ্যানালাইসিস, তথ্য যাচাই, ডেটা আর সফটওয়্যার বানানো, এসব নিয়েই আমার রোজকার কাজ। ২০টার বেশি রিসার্চ প্রজেক্টে কাজ করেছি।\n\nআমার ফেসবুক প্রোফাইলে থাকা ভিডিওগুলো সম্পূর্ণ এআই দিয়ে বানানো, ঘুরে আসতে পারেন।\n\nক্লাসে সেই অভিজ্ঞতা থেকেই দেখাব, এআই কোথায় কাজ বাঁচায় আর কোথায় ভুল করে।'
WHERE "kind" = 'LIVE' AND "instructorBio" = E'তথ্য যাচাই, ডেটা আর সফটওয়্যার বানানো, এই তিনটা নিয়েই আমার রোজকার কাজ। ২০টার বেশি রিসার্চ প্রজেক্টে কাজ করেছি। Nexus ERP আর FileDeck নিজে বানিয়েছি।\n\nক্লাসে সেই অভিজ্ঞতা থেকেই দেখাব, এআই কোথায় কাজ বাঁচায় আর কোথায় ভুল করে।';
