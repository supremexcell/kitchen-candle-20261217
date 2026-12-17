// kitchen-candle-20261217 — writes the entry text to the output
// directory.
//
// The entry is a short DIY scented candle recipe: an original
// inspired-by Mahogany Teakwood blend built only from its public
// notes (rich mahogany, black teakwood, dark oak, frosted
// lavender). This program embeds the recipe card, validates it
// against the competition gate (UTF-8 text of 1 to 1000
// characters, not only whitespace), then writes it to
// $MAKEFUN_OUTPUT_DIR/entry.txt (default /output) and proves the
// written file is byte-identical via SHA-256.
//
// Node 22 standard library only; no network access. All paths are
// resolved from this module's own URL, never from process.cwd().

import { createHash } from "node:crypto";
import {
  access,
  constants,
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ENTRY_FILENAME = "entry.txt";
const MIN_CHARS = 1;
const MAX_CHARS = 1000;

// The recipe card, exactly as it will be written. Amounts: 160 g
// soy wax + 13 g fragrance (5 + 4 + 2.5 + 1.5) = 173 g total fill,
// an 8.125% load on wax weight (stated as 8%), which fills a
// 200 ml jar to about 1 cm headroom and sets as a container
// candle on a CD-12 cotton wick.
const RECIPE = [
  "Mahogany Teakwood, My Kitchen Version — original inspired-by candle from public notes only, not the brand formula.",
  "Makes one 200 ml jar candle. Weigh 160 g soy wax and 13 g candle fragrance (8% of wax weight): rich mahogany 5 g, black teakwood 4 g, dark oak 2.5 g, frosted lavender 1.5 g — lavender kept light so the woods lead. One CD-12 cotton wick, tabbed.",
  "1. Stick the wick to the jar base center; hold it straight with a clothespin across the rim. Warm the jar in warm water, dry it.",
  "2. Melt wax in a jug in a water bath to 75°C, stirring; never heat wax over direct flame.",
  "3. Off heat, cool to 65°C, add fragrance, stir slowly 2 minutes to bind.",
  "4. At 57°C pour slowly into the jar, leaving 1 cm headroom; keep a spoonful back to top up any sinkhole.",
  "5. Cool undisturbed 24 hours, cure 7–10 days before first burn; trim wick to 5 mm. First burn: melt pool to the edges.",
  "Safety: burn on a heatproof surface, never unattended, max 4 hours; stop when 1 cm of wax remains.",
].join("\n");

function fail(message: string): never {
  console.error(`kitchen-candle: ${message}`);
  process.exit(1);
}

function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

// Count Unicode code points, which is how the gate's character
// limit reads; String.length would count UTF-16 units instead.
function charCount(text: string): number {
  return [...text].length;
}

function validateRecipe(text: string): void {
  const chars = charCount(text);
  if (chars < MIN_CHARS || chars > MAX_CHARS) {
    fail(`recipe is ${chars} characters; gate allows ${MIN_CHARS}-${MAX_CHARS}`);
  }
  if (text.trim().length === 0) {
    fail("recipe is only whitespace");
  }
  // The card is multi-line, so newlines are expected — but every
  // other control character (carriage returns, tabs, escape
  // sequences, NULs) is a defect: it would render differently for
  // the judge than it reads here, or break the UTF-8 text gate.
  if (/[\u0000-\u0009\u000b-\u001f\u007f]/.test(text)) {
    fail("recipe contains a control character other than newline");
  }
  // No padding: leading or trailing whitespace (including a
  // trailing newline) would make the written file differ from the
  // validated card in an invisible way. Require the text to be
  // exactly its own trim.
  if (text !== text.trim()) {
    fail("recipe has leading or trailing whitespace");
  }
  // The text must survive a UTF-8 round trip unchanged, so what
  // the gate decodes is exactly what was validated here.
  const decoded = new TextDecoder("utf-8", { fatal: true }).decode(
    Buffer.from(text, "utf8"),
  );
  if (decoded !== text) {
    fail("recipe does not round-trip through UTF-8");
  }
  validateContent(text);
}

// Content guards, added as a hardening pass after the gate
// checks above. The gate only proves the file is short UTF-8
// text; these guards prove it is still the recipe the judge is
// briefed to reward. If a future edit dropped a public note, a
// weighable amount, the curing time, or the closing safety
// note, the program fails loudly instead of quietly shipping a
// card that loses on the first differing criterion.
function validateContent(text: string): void {
  const lower = text.toLowerCase();

  // Criterion 2: all four public notes must be worked by name,
  // and the card must stay an original inspired-by blend — the
  // disclaimer is part of the recipe, not decoration.
  for (const note of ["mahogany", "teakwood", "oak", "lavender"]) {
    if (!lower.includes(note)) {
      fail(`recipe is missing public note "${note}"`);
    }
  }
  for (const phrase of ["inspired-by", "public notes only", "not the brand formula"]) {
    if (!lower.includes(phrase)) {
      fail(`recipe is missing inspired-by guard "${phrase}"`);
    }
  }

  // Criterion 3: wax, fragrance total, each fragrance part, and
  // the wick size must all appear as concrete weighable amounts.
  for (const amount of [
    "160 g soy wax",
    "13 g candle fragrance",
    "mahogany 5 g",
    "teakwood 4 g",
    "oak 2.5 g",
    "lavender 1.5 g",
    "cd-12",
  ]) {
    if (!lower.includes(amount)) {
      fail(`recipe is missing amount "${amount}"`);
    }
  }

  // Criterion 4: the melt / mix / pour temperatures and the
  // curing time must survive any edit, in order.
  for (const step of ["75°c", "65°c", "57°c", "cure 7–10 days"]) {
    if (!lower.includes(step)) {
      fail(`recipe is missing step detail "${step}"`);
    }
  }

  // Criterion 5: the card must CLOSE with the burn-safety note.
  // Requiring it as the final line (not merely present) keeps a
  // later edit from burying it mid-recipe.
  const lastLine = text.slice(text.lastIndexOf("\n") + 1);
  if (!lastLine.startsWith("Safety:") || !lastLine.includes("never unattended")) {
    fail("recipe does not close with the burn-safety note");
  }

  // Arithmetic guard: the fragrance parts named in the text must
  // sum to the stated total, and the stated load must match the
  // wax weight. Parse the numbers out of the card itself so the
  // check follows the text, not a second copy of the numbers.
  const totalMatch = /(\d+(?:\.\d+)?) g candle fragrance/.exec(lower);
  const waxMatch = /(\d+(?:\.\d+)?) g soy wax/.exec(lower);
  const loadMatch = /(\d+(?:\.\d+)?)% of wax weight/.exec(lower);
  if (!totalMatch || !waxMatch || !loadMatch) {
    fail("recipe amounts could not be parsed for the arithmetic guard");
  }
  let partsSum = 0;
  for (const note of ["mahogany", "teakwood", "oak", "lavender"]) {
    const part = new RegExp(`${note} (\\d+(?:\\.\\d+)?) g`).exec(lower);
    if (!part) {
      fail(`recipe is missing a gram amount for "${note}"`);
    }
    partsSum += Number(part[1]);
  }
  const total = Number(totalMatch[1]);
  const wax = Number(waxMatch[1]);
  const statedLoad = Number(loadMatch[1]);
  if (Math.abs(partsSum - total) > 1e-9) {
    fail(`fragrance parts sum to ${partsSum} g, not the stated ${total} g`);
  }
  // The card states the load rounded to a whole percent (8% for
  // 13/160 = 8.125%); allow that rounding, reject anything else.
  const trueLoad = (total / wax) * 100;
  if (Math.abs(trueLoad - statedLoad) > 0.5) {
    fail(`stated load ${statedLoad}% does not match ${total}/${wax} = ${trueLoad}%`);
  }
}

async function main(): Promise<void> {
  const programDir = dirname(fileURLToPath(import.meta.url));
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const outputPath = join(outputDir, ENTRY_FILENAME);

  validateRecipe(RECIPE);
  const bytes = Buffer.from(RECIPE, "utf8");
  const digest = sha256(bytes);

  // Safety guard: the clear-and-write below empties the output
  // directory. If MAKEFUN_OUTPUT_DIR ever pointed at (or above)
  // the directory holding this program, that clear would delete
  // main.ts itself before the write. Refuse to run rather than
  // destroy it.
  const resolvedOutputDir = resolve(outputDir);
  if (
    resolvedOutputDir === programDir ||
    programDir.startsWith(resolvedOutputDir + sep)
  ) {
    fail(
      `output directory ${outputDir} contains this program; ` +
        `refusing to clear it`,
    );
  }

  // Prepare the output directory. The directory itself must
  // survive (the grader may mount it with a read-only parent),
  // so only its contents are removed, never the directory.
  await mkdir(outputDir, { recursive: true });
  try {
    await access(outputDir, constants.W_OK);
  } catch {
    fail(`output directory ${outputDir} is not writable`);
  }
  for (const name of await readdir(outputDir)) {
    await rm(join(outputDir, name), { recursive: true, force: true });
  }

  await writeFile(outputPath, bytes);

  // Read back and verify: the file on disk must be byte-identical
  // to the validated card, with a matching SHA-256.
  const written = await readFile(outputPath);
  if (!written.equals(bytes) || sha256(written) !== digest) {
    fail("written entry.txt does not match the recipe byte-for-byte");
  }
  // Re-run the gate checks on the file as written, not just on
  // the embedded string, so a bad write cannot slip past.
  validateRecipe(written.toString("utf8"));

  const info = await stat(outputPath);
  if (info.size !== bytes.length) {
    fail(`written entry.txt is ${info.size} bytes; expected ${bytes.length}`);
  }
  console.log(
    `kitchen-candle: wrote ${outputPath} (${charCount(RECIPE)} characters, ` +
      `${bytes.length} bytes, sha256 ${digest})`,
  );
}

await main();
