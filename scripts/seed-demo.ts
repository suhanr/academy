import "dotenv/config";
// Adds the flagship course to the database in DATABASE_URL (once; see src/server/demo/seed.ts).
// Its worksheets go to VIDEO_DIR, so run it where the web server's volume is mounted. In
// production the server does this by itself when it starts.
import { seedDemoContent } from "@/server/demo/seed";

seedDemoContent()
  .then((r) => {
    console.log(r === "seeded" ? "The flagship course was added." : "The flagship course is already there or was added before; nothing to do.");
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
