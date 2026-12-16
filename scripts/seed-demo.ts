import "dotenv/config";
// Adds the demo courses to the database in DATABASE_URL (once; see src/server/demo/seed.ts).
import { seedDemoContent } from "@/server/demo/seed";

seedDemoContent()
  .then((r) => {
    console.log(r === "seeded" ? "Demo courses added." : "Demo courses were already added before; nothing to do.");
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
