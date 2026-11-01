// Runs before `npm test`, `db:*` and the pipeline scripts. Sees the same env they will.
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
import { localDatabaseProblem } from "../lib/db/local-guard";

const problem = localDatabaseProblem(process.env);
if (problem) {
  console.error(`Refusing to run: ${problem}`);
  process.exit(1);
}
