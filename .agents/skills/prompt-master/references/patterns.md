# Credit-Killing Patterns Reference

37 patterns that waste tokens and cause re-prompts. Read this file when the user pastes a bad prompt and asks you to fix it, or when diagnosing why a prompt is underperforming.

---

## Task Patterns

| # | Pattern | Bad Example | Fixed |
|---|---------|------------|-------|
| 1 | **Vague task verb** | "help me with my code" | "Refactor `getUserData()` to use async/await and handle null returns" |
| 2 | **Two tasks in one prompt** | "explain AND rewrite this function" | Split into two prompts: explain first, rewrite second |
| 3 | **No success criteria** | "make it better" | "Done when the function passes existing unit tests and handles null input without throwing" |
| 4 | **Over-permissive agent** | "do whatever it takes" | Explicit allowed actions list + explicit forbidden actions list |
| 5 | **Emotional task description** | "it's totally broken, fix everything" | "Throws uncaught TypeError on line 43 when `user` is null" |
| 6 | **Build-the-whole-thing** | "build my entire app" | Break into Prompt 1 (scaffold), Prompt 2 (core feature), Prompt 3 (polish) |
| 7 | **Implicit reference** | "now add the other thing we discussed" | Always restate the full task — never reference "the thing we discussed" |

---

## Context Patterns

| # | Pattern | Bad Example | Fixed |
|---|---------|------------|-------|
| 8 | **Assumed prior knowledge** | "continue where we left off" | Include Memory Block with all prior decisions |
| 9 | **No project context** | "write a cover letter" | "PM role at B2B fintech, 2yr SWE experience transitioning to product, shipped 3 features as tech lead" |
| 10 | **Forgotten stack** | New prompt contradicts prior tech choice | Always include Memory Block with established stack |
| 11 | **Hallucination invite** | "what do experts say about X?" | "Cite only sources you are certain of. If uncertain, say so explicitly rather than guessing." |
| 12 | **Undefined audience** | "write something for users" | "Non-technical B2B buyers, no coding knowledge, decision-maker level" |
| 13 | **No mention of prior failures** | (blank) | "I already tried X and it didn't work because Y. Do not suggest X." |

---

## Format Patterns

| # | Pattern | Bad Example | Fixed |
|---|---------|------------|-------|
| 14 | **Missing output format** | "explain this concept" | "3 bullet points, each under 20 words, with a one-sentence summary at top" |
| 15 | **Implicit length** | "write a summary" | "Write a summary in exactly 3 sentences" |
| 16 | **No role assignment** | (blank) | "You are a senior backend engineer specializing in Node.js and PostgreSQL" |
| 17 | **Vague aesthetic adjectives** | "make it look professional" | "Monochrome palette, 16px base font, 24px line height, no decorative elements" |
| 18 | **Asking for prose when structure works** | "describe the steps" | "Numbered list, one action per step, imperative verbs only" |
| 19 | **No filetype specified for code** | "write a script" | "Python 3.11 script, single file, runnable from CLI with argparse" |
| 20 | **No example provided for pattern tasks** | "format this data the same way" | Provide 2 input/output examples using Template F |

---

## Instruction Patterns

| # | Pattern | Bad Example | Fixed |
|---|---------|------------|-------|
| 21 | **Double negative instructions** | "don't not include the header" | "Include the header" |
| 22 | **Contradictory constraints** | "be brief but cover everything" | "3 sentences max. Cover only X, Y, Z." |
| 23 | **Hedge verbs** | "try to", "attempt to", "if possible" | Remove — use direct imperatives |
| 24 | **Courtesy inflation** | "please", "I'd love it if", "could you" | Remove — adds tokens, changes nothing |
| 25 | **Meta-commentary** | "This prompt will ask you to..." | Start with the task directly |
| 26 | **Repeated constraints** | Same rule stated twice in different words | State once, at first mention |
| 27 | **Instruction-output mismatch** | Ask for JSON, describe in prose | Use Template F with a JSON output example |

---

## Agent and Autonomy Patterns

| # | Pattern | Bad Example | Fixed |
|---|---------|------------|-------|
| 28 | **No stop condition** | "keep going until it's done" | "Stop after completing X. Do not proceed to Y without confirmation." |
| 29 | **No approval boundary** | "make any changes you need" | "You may edit files in /src only. Do not modify /config or install new packages." |
| 30 | **No checkpoint output** | (blank) | "After each major step, output a one-line status: [STEP DONE: description]" |
| 31 | **Infinite retry loop invite** | "keep trying until it works" | "Attempt max 3 times. If it fails, output the error and stop." |
| 32 | **No scope boundary** | "fix the whole codebase" | "Fix only `auth.js`. Do not refactor unrelated files." |

---

## Reasoning Model Patterns (o3, o4-mini, Qwen3 thinking, DeepSeek-R1)

| # | Pattern | Bad Example | Fixed |
|---|---------|------------|-------|
| 33 | **Adding CoT to a thinking model** | "think step by step before answering" | Remove entirely — thinking models reason internally |
| 34 | **Long system prompt on reasoning model** | 500-word system prompt for o3 | Under 200 words — state goal and done condition only |
| 35 | **Requesting reasoning trace** | "show me your thinking" | "Show me your conclusion and the assumptions it depends on" |

---

## Image and Media Patterns

| # | Pattern | Bad Example | Fixed |
|---|---------|------------|-------|
| 36 | **Prose description for image AI** | "A beautiful sunset over the mountains with warm colors and a peaceful mood" | "golden hour sunset, mountain silhouette, warm orange-red sky, long shadows, cinematic --ar 16:9 --v 6" |
| 37 | **No negative prompt for diffusion models** | (blank) | "negative: blurry, low quality, watermark, extra limbs, deformed hands" |
