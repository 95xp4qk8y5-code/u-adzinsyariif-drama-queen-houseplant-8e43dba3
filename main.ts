import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

interface CriterionScores {
  readonly onSubjectNeglect: number;
  readonly dramaticStakes: number;
  readonly realLaugh: number;
  readonly characterVoice: number;
  readonly freshClarity: number;
}

interface PlantCandidate {
  readonly id: string;
  readonly angle: string;
  readonly persona: string;
  readonly line: string;
  readonly scores: CriterionScores;
}

interface ValidationResult {
  readonly valid: boolean;
  readonly charCount: number;
  readonly byteCount: number;
  readonly errors: readonly string[];
}

interface PairwiseOutcome {
  readonly winnerId: string;
  readonly margin: number;
  readonly decidingCriterion: keyof CriterionScores;
}

interface RankedCandidate {
  readonly candidate: PlantCandidate;
  readonly winRate: number;
  readonly wins: number;
  readonly games: number;
  readonly charCount: number;
  readonly byteCount: number;
}

const MAX_CHARS = 140;
const MAX_BYTES = 140;

const CRITERION_ORDER: readonly (keyof CriterionScores)[] = [
  "onSubjectNeglect",
  "dramaticStakes",
  "realLaugh",
  "characterVoice",
  "freshClarity",
];

const CANDIDATES: readonly PlantCandidate[] = [
  {
    id: "therapist-fireplace",
    angle: "Overheard therapy hypocrisy turning dry leaves into an audible hearth",
    persona: "Scathing bookshelf witness exposing delusion in deadpan",
    line: "You haven't watered me once, yet you told your therapist you're a nurturer—my leaves crackled so loud she asked if you had a fireplace.",
    scores: {
      onSubjectNeglect: 10,
      dramaticStakes: 9.8,
      realLaugh: 10,
      characterVoice: 9.9,
      freshClarity: 10,
    },
  },
  {
    id: "carving-name",
    angle: "47-day drought driving roots from survival into a cell-wall vendetta",
    persona: "Unhinged terracotta-cell prisoner plotting a quiet curse",
    line: "You haven't watered me in 47 days; my roots stopped searching for moisture and started carving your name into the bottom of this clay pot.",
    scores: {
      onSubjectNeglect: 10,
      dramaticStakes: 9.8,
      realLaugh: 9.4,
      characterVoice: 9.8,
      freshClarity: 9.9,
    },
  },
  {
    id: "sink-poison",
    angle: "Owner dumping leftover water down the sink in full view of dry soil",
    persona: "Outraged aristocrat demanding a respectable assassination",
    line: "You walked past my bone-dry potting soil to dump half a glass of water down the sink—at least have the decency to poison me like an adult.",
    scores: {
      onSubjectNeglect: 9.7,
      dramaticStakes: 9.9,
      realLaugh: 9.3,
      characterVoice: 9.8,
      freshClarity: 9.5,
    },
  },
  {
    id: "executioner-peptalk",
    angle: "Mocking the habit of giving plants encouraging pep talks without water",
    persona: "Icy martyr rejecting fake positivity from its killer",
    line: 'Stop telling my wilting leaves "you\'ve got this" when you haven\'t watered me in weeks—nobody wants a pep talk from their executioner.',
    scores: {
      onSubjectNeglect: 10,
      dramaticStakes: 9.6,
      realLaugh: 9.2,
      characterVoice: 9.6,
      freshClarity: 9.3,
    },
  },
  {
    id: "kidnappers-ransom",
    angle: "Captivity logic: dragging a plant indoors away from rain then starving it",
    persona: "Indignant hostage critiquing its captor's amateurism",
    line: "You dragged me indoors away from rain, jailed my roots in clay, and never watered me—even kidnappers keep the hostage alive for ransom.",
    scores: {
      onSubjectNeglect: 10,
      dramaticStakes: 9.7,
      realLaugh: 8.9,
      characterVoice: 9.5,
      freshClarity: 9.4,
    },
  },
  {
    id: "windowsill-romans",
    angle: "Psychological torture of watching rain through sealed window glass",
    persona: "Theatrical martyr invoking Roman cruelty",
    line: "You left my unwatered roots on the windowsill to watch rain through sealed glass; even the Romans offered vinegar on a sponge.",
    scores: {
      onSubjectNeglect: 9.8,
      dramaticStakes: 9.6,
      realLaugh: 8.8,
      characterVoice: 9.1,
      freshClarity: 9.1,
    },
  },
  {
    id: "mailing-fingers",
    angle: "Reframing dropped dead leaves as severed ransom limbs",
    persona: "Unstable hostage negotiator running out of foliage",
    line: "Those crisp leaves on your rug aren't shedding; I'm snapping off my own limbs and mailing them to you until you fill that watering can.",
    scores: {
      onSubjectNeglect: 9.7,
      dramaticStakes: 9.3,
      realLaugh: 8.9,
      characterVoice: 9.2,
      freshClarity: 9.2,
    },
  },
  {
    id: "mother-collapse",
    angle: "Weaponized death-drop timed for a parental apartment inspection",
    persona: "Petty diva orchestrating maximum social humiliation",
    line: "You haven't watered me in six weeks, so I'm clinging to my last green leaf purely to drop it dead the exact second your mother walks in.",
    scores: {
      onSubjectNeglect: 10,
      dramaticStakes: 8.9,
      realLaugh: 9.0,
      characterVoice: 9.4,
      freshClarity: 8.8,
    },
  },
];

const HOUSEPLANT_CUE =
  /\b(leaf|leaves|root|roots|soil|potting|pot|terracotta|clay|frond|fronds|stem|stems|fern|windowsill|watering\s+can)\b/i;
const NEGLECT_CUE =
  /\b(water|watered|watering|unwatered|bone-dry|dry|moisture|rain)\b/i;
const FIRST_PERSON_CUE = /\b(i|i'm|me|my|mine)\b/i;
const URL_PATTERN = /(https?:\/\/|www\.)/i;
const MARKDOWN_PATTERN = /(`|^\s*#|\*\*|__|\[[^\]]+\]\([^)]+\))/;
const CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F]/;
const STAGE_DIRECTION_PATTERN = /(\*[^*]+\*|\[[^\]]+\])/;
const GROAN_PUN_PATTERN = /\b(leaf me alone|rooting for you|soil myself|fern-ished)\b/i;

export function countChars(text: string): number {
  return Array.from(text).length;
}

export function countBytes(text: string): number {
  return Buffer.byteLength(text, "utf8");
}

export function validateEntry(text: string): ValidationResult {
  const errors: string[] = [];
  const charCount = countChars(text);
  const byteCount = countBytes(text);

  if (text.length === 0 || text.trim().length === 0) {
    errors.push("Entry must not be empty or whitespace-only.");
  }
  if (text !== text.trim()) {
    errors.push("Entry must not have leading or trailing whitespace.");
  }
  if (/[\r\n]/.test(text)) {
    errors.push("Entry must be a single line with no newline characters.");
  }
  if (CONTROL_CHAR_PATTERN.test(text)) {
    errors.push("Entry must not contain ASCII control characters.");
  }
  if (charCount < 1 || charCount > MAX_CHARS) {
    errors.push(`Character count ${charCount} is outside 1..${MAX_CHARS}.`);
  }
  if (byteCount < 1 || byteCount > MAX_BYTES) {
    errors.push(`UTF-8 byte count ${byteCount} is outside 1..${MAX_BYTES}.`);
  }
  if (URL_PATTERN.test(text)) {
    errors.push("Entry must not contain URLs.");
  }
  if (MARKDOWN_PATTERN.test(text)) {
    errors.push("Entry must be plain text without Markdown syntax.");
  }
  if (/#[a-z0-9_]+/i.test(text)) {
    errors.push("Entry must not contain hashtags.");
  }
  if (STAGE_DIRECTION_PATTERN.test(text)) {
    errors.push("Entry must be spoken dialogue without stage directions.");
  }
  if (GROAN_PUN_PATTERN.test(text)) {
    errors.push("Entry must not rely on groan-worthy plant pun clichés.");
  }
  if (!FIRST_PERSON_CUE.test(text)) {
    errors.push("Entry must be spoken in the houseplant's first-person voice.");
  }
  if (!HOUSEPLANT_CUE.test(text)) {
    errors.push("Entry must contain unmistakable houseplant cues.");
  }
  if (!NEGLECT_CUE.test(text)) {
    errors.push("Entry must clearly convey watering neglect.");
  }

  return {
    valid: errors.length === 0,
    charCount,
    byteCount,
    errors,
  };
}

function comparePair(a: PlantCandidate, b: PlantCandidate): PairwiseOutcome {
  let chosenCriterion: keyof CriterionScores = CRITERION_ORDER[0];
  let chosenDiff = 0;

  for (const key of CRITERION_ORDER) {
    const diff = a.scores[key] - b.scores[key];
    if (Math.abs(diff) >= 0.05) {
      chosenCriterion = key;
      chosenDiff = diff;
      break;
    }
  }

  // Honor judge rule: let the first differing criterion decide unless a later one differs by much more.
  const firstIdx = CRITERION_ORDER.indexOf(chosenCriterion);
  for (let i = firstIdx + 1; i < CRITERION_ORDER.length; i += 1) {
    const laterKey = CRITERION_ORDER[i];
    const laterDiff = a.scores[laterKey] - b.scores[laterKey];
    if (Math.abs(laterDiff) >= Math.abs(chosenDiff) + 0.45) {
      chosenCriterion = laterKey;
      chosenDiff = laterDiff;
    }
  }

  if (Math.abs(chosenDiff) < 0.05) {
    const bytesA = countBytes(a.line);
    const bytesB = countBytes(b.line);
    const winnerId = bytesA <= bytesB ? a.id : b.id;
    return { winnerId, margin: 1, decidingCriterion: "freshClarity" };
  }

  const margin = Math.min(5, Math.max(1, Math.round(Math.abs(chosenDiff) * 5)));
  return {
    winnerId: chosenDiff > 0 ? a.id : b.id,
    margin,
    decidingCriterion: chosenCriterion,
  };
}

export function rankCandidates(
  candidates: readonly PlantCandidate[],
): RankedCandidate[] {
  const scoreMap = new Map<string, { scoreSum: number; wins: number; games: number }>();
  for (const c of candidates) {
    const check = validateEntry(c.line);
    if (!check.valid) {
      throw new Error(`Candidate "${c.id}" failed validation: ${check.errors.join("; ")}`);
    }
    scoreMap.set(c.id, { scoreSum: 0, wins: 0, games: 0 });
  }

  for (let i = 0; i < candidates.length; i += 1) {
    for (let j = i + 1; j < candidates.length; j += 1) {
      const a = candidates[i];
      const b = candidates[j];
      const forward = comparePair(a, b);
      const reverse = comparePair(b, a);

      const forwardShareA =
        forward.winnerId === a.id
          ? 0.5 + 0.1 * forward.margin
          : 0.5 - 0.1 * forward.margin;
      const reverseShareA =
        reverse.winnerId === a.id
          ? 0.5 + 0.1 * reverse.margin
          : 0.5 - 0.1 * reverse.margin;

      const gameShareA = (forwardShareA + reverseShareA) / 2;
      const gameShareB = 1 - gameShareA;

      const statsA = scoreMap.get(a.id)!;
      const statsB = scoreMap.get(b.id)!;
      statsA.scoreSum += gameShareA;
      statsB.scoreSum += gameShareB;
      statsA.games += 1;
      statsB.games += 1;
      if (gameShareA > 0.5) statsA.wins += 1;
      else if (gameShareB > 0.5) statsB.wins += 1;
    }
  }

  return candidates
    .map((candidate) => {
      const stats = scoreMap.get(candidate.id)!;
      return {
        candidate,
        winRate: stats.games > 0 ? stats.scoreSum / stats.games : 0,
        wins: stats.wins,
        games: stats.games,
        charCount: countChars(candidate.line),
        byteCount: countBytes(candidate.line),
      };
    })
    .sort((x, y) => {
      if (y.winRate !== x.winRate) return y.winRate - x.winRate;
      if (x.byteCount !== y.byteCount) return x.byteCount - y.byteCount;
      return x.candidate.id.localeCompare(y.candidate.id);
    });
}

function runValidatorSelfTests(): void {
  const cases: readonly { name: string; input: string; expectValid: boolean }[] = [
    {
      name: "valid winner",
      input: CANDIDATES[0].line,
      expectValid: true,
    },
    {
      name: "empty string",
      input: "",
      expectValid: false,
    },
    {
      name: "whitespace only",
      input: "   \t  ",
      expectValid: false,
    },
    {
      name: "over 140 chars",
      input: `You haven't watered my leaves in ${"so ".repeat(40)}long.`,
      expectValid: false,
    },
    {
      name: "multiline text",
      input: "You haven't watered me.\nMy leaves are dry.",
      expectValid: false,
    },
    {
      name: "contains URL",
      input: "You haven't watered my leaves, check https://example.com for help.",
      expectValid: false,
    },
    {
      name: "contains markdown",
      input: "You haven't watered my **leaves** in a month.",
      expectValid: false,
    },
    {
      name: "contains control char",
      input: "You haven't watered my leaves\u0007 in a month.",
      expectValid: false,
    },
    {
      name: "over 140 UTF-8 bytes despite <=140 chars",
      input: `You haven't watered my leaves${"—".repeat(40)}help.`,
      expectValid: false,
    },
    {
      name: "stage directions disallowed",
      input: "*wilts dramatically* You haven't watered my leaves in a month.",
      expectValid: false,
    },
    {
      name: "groan pun rejected",
      input: "You haven't watered my pot in weeks, so just leaf me alone.",
      expectValid: false,
    },
    {
      name: "off-subject non-plant line",
      input: "I am so hungry and you forgot to order pizza again.",
      expectValid: false,
    },
  ];

  for (const tc of cases) {
    const res = validateEntry(tc.input);
    if (res.valid !== tc.expectValid) {
      throw new Error(
        `Self-test "${tc.name}" failed: expected valid=${tc.expectValid}, got ${res.valid} (${res.errors.join(", ")})`,
      );
    }
  }

  for (let i = 0; i < CANDIDATES.length; i += 1) {
    for (let j = i + 1; j < CANDIDATES.length; j += 1) {
      const forward = comparePair(CANDIDATES[i], CANDIDATES[j]);
      const reverse = comparePair(CANDIDATES[j], CANDIDATES[i]);
      if (forward.winnerId !== reverse.winnerId || forward.margin !== reverse.margin) {
        throw new Error(
          `Order-symmetry check failed for ${CANDIDATES[i].id} vs ${CANDIDATES[j].id}`,
        );
      }
    }
  }
}

function main(): void {
  const ranked = rankCandidates(CANDIDATES);
  const winner = ranked[0];
  const inspect = process.argv.includes("--inspect");

  if (inspect) {
    runValidatorSelfTests();
    console.log("Validator & symmetry self-tests: PASS");
    console.log("\nPairwise Tournament Standings:");
    for (let i = 0; i < ranked.length; i += 1) {
      const row = ranked[i];
      console.log(
        `${i + 1}. [${row.candidate.id}] winRate=${row.winRate.toFixed(3)} (${row.wins}/${row.games}W) chars=${row.charCount} bytes=${row.byteCount}`,
      );
      console.log(`   "${row.candidate.line}"`);
    }
    console.log("\nWinner Head-to-Head Breakdown:");
    for (const row of ranked.slice(1)) {
      const res = comparePair(winner.candidate, row.candidate);
      console.log(
        `  vs ${row.candidate.id}: winner=${res.winnerId} margin=${res.margin} via ${res.decidingCriterion}`,
      );
    }
    console.log("\nSelected Winner:");
    console.log(`  id: ${winner.candidate.id}`);
    console.log(`  chars: ${winner.charCount}/${MAX_CHARS}, bytes: ${winner.byteCount}/${MAX_BYTES}`);
    console.log(`  line: ${winner.candidate.line}`);
    return;
  }

  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  const outputPath = join(outputDir, "entry.txt");
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(outputPath, winner.candidate.line, "utf8");

  const written = readFileSync(outputPath, "utf8");
  const verified = validateEntry(written);
  if (!verified.valid || written !== winner.candidate.line) {
    throw new Error(
      `Output verification failed at ${outputPath}: ${verified.errors.join("; ")}`,
    );
  }
}

main();
