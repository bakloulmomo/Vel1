import "./_env";
import { applicaMigrazioni } from "../src/db";
await applicaMigrazioni();
console.log("Migrazioni applicate.");
process.exit(0);
