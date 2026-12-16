import { cpSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const monaco = dirname(require.resolve("monaco-editor/package.json"));
// Include the AMD loader, workers, styles and language packs on our own origin.
cpSync(join(monaco, "min/vs"), "public/monaco/vs", { recursive: true });
cpSync(join(monaco, "LICENSE"), "public/monaco/LICENSE");
cpSync(join(monaco, "ThirdPartyNotices.txt"), "public/monaco/ThirdPartyNotices.txt");
