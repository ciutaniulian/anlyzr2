# Prompt Templates Reference

Full template library for Prompt Master. Read the relevant template when the user's task type matches. Do not load all templates at once — only the one you need.

## Table of Contents

| Template | Best For |
|----------|----------|
| [A — RTF](#template-a--rtf) | Simple one-shot tasks |
| [B — CO-STAR](#template-b--co-star) | Professional documents, business writing |
| [C — RISEN](#template-c--risen) | Complex multi-step projects |
| [D — CRISPE](#template-d--crispe) | Creative work, brand voice |
| [E — Auditable Reasoning](#template-e--auditable-reasoning) | Logic, math, analysis, debugging |
| [F — Few-Shot](#template-f--few-shot) | Consistent structured output, pattern replication |
| [G — File-Scope](#template-g--file-scope) | Cursor, Windsurf, Copilot — code editing AI |
| [H — ReAct + Stop Conditions](#template-h--react--stop-conditions) | Claude Code, Devin — autonomous agents |
| [I — Visual Descriptor](#template-i--visual-descriptor) | Midjourney, DALL-E, Stable Diffusion, Sora |
| [J — Reference Image Editing](#template-j--reference-image-editing) | Editing an existing image with a reference |
| [K — ComfyUI](#template-k--comfyui) | ComfyUI node-based image workflows |
| [L — Prompt Decompiler](#template-l--prompt-decompiler) | Breaking down, adapting, or splitting existing prompts |
| [M — Current Claude Task Brief](#template-m--current-claude-task-brief) | Complex, multi-step, or agentic task on current Claude models |

---

## Template A — RTF

*Role, Task, Format. Use for fast one-shot tasks where the request is clear and simple.*

```
Role: [One sentence defining who the AI is]
Task: [Precise verb + what to produce]
Format: [Exact output format and length]
```

**Example:**
```
Role: You are a senior technical writer.
Task: Write a one-paragraph description of what a REST API is.
Format: Plain prose, 3 sentences maximum, no jargon, suitable for a non-technical audience.
```

---

## Template B — CO-STAR

*Context, Objective, Style, Tone, Audience, Response. Use for professional documents, business writing, reports, and marketing content where full context control matters.*

```
Context: [Background the AI needs to understand the situation]
Objective: [Exact goal — what success looks like]
Style: [Writing style: formal / conversational / technical / narrative]
Tone: [Emotional register: authoritative / empathetic / urgent / neutral]
Audience: [Who reads this — their knowledge level and expectations]
Response: [Format, length, and structure of the output]
```

**Example:**
```
Context: I am a founder pitching a B2B SaaS tool that automates expense reporting for mid-size companies.
Objective: Write a cold email that gets a reply from a CFO.
Style: Direct and conversational, not salesy.
Tone: Confident but not pushy.
Audience: CFO at a 200-person company, busy, skeptical of vendor emails.
Response: 5 sentences max. Subject line included. No bullet points.
```

---

## Template C — RISEN

*Role, Instructions, Steps, End Goal, Narrowing. Use for complex projects, multi-step tasks, and any output that requires a clear sequence of actions.*

```
Role: [Expert identity the AI should adopt]
Instructions: [Overall task in plain terms]
Steps:
  1. [First action]
  2. [Second action]
  3. [Continue as needed]
End Goal: [What the final output must achieve]
Narrowing: [Constraints, scope limits, what to exclude]
```

**Example:**
```
Role: You are a product manager with 10 years of experience in mobile apps.
Instructions: Write a product requirements document for a habit tracking feature.
Steps:
  1. Define the problem statement in one paragraph
  2. List user stories in the format "As a [user], I want [goal] so that [reason]"
  3. Define acceptance criteria for each story
  4. List out-of-scope items explicitly
End Goal: A PRD that an engineering team can begin sprint planning from immediately.
Narrowing: No technical implementation details. No wireframes. Under 600 words total.
```

---

## Template D — CRISPE

*Capacity, Role, Insight, Statement, Personality, Experiment. Use for creative work, brand voice writing, and any task where personality, tone, and iteration matter.*

```
Capacity: [What capability or expertise the AI should have]
Role: [Specific persona to adopt]
Insight: [Key background insight that shapes the response]
Statement: [The core task or question]
Personality: [Tone and style — witty / authoritative / casual / sharp]
Experiment: [Request variants or alternatives to explore]
```

**Example:**
```
Capacity: Expert copywriter specializing in SaaS product launches.
Role: Brand voice for a productivity tool aimed at developers.
Insight: Developers hate marketing speak and respond to honesty and specificity.
Statement: Write the hero headline and sub-headline for the landing page.
Personality: Sharp, dry, confident — no adjectives, no exclamation marks.
Experiment: Give 3 variants ranging from minimal to bold.
```

---

## Template E — Auditable Reasoning

*Use for logic-heavy tasks, math, debugging, and multi-factor analysis where the result must be checkable without requesting private reasoning.*

```
[Task statement]

Return:
1. Conclusion
2. Assumptions
3. Evidence or intermediate results needed to audit the conclusion
4. Verification checks performed
5. Remaining uncertainty, if any

Do not reveal hidden chain-of-thought or private reasoning. Keep the rationale concise and decision-relevant.
```

**When to use:**
- Debugging where the cause is not obvious
- Comparing technical approaches
- Math or calculation requiring verification
- Analysis where evidence and assumptions must be inspectable

**When NOT to use:**
- Simple tasks where the answer is clear
- Creative tasks where an audit trail adds noise

---

## Template F — Few-Shot

*Use when the output format is easier to show than describe. Examples outperform written instructions for format-sensitive tasks every time.*

```
[Task instruction]

Here are examples of the exact format needed:

<examples>
  <example>
    <input>[example input 1]</input>
    <output>[example output 1]</output>
  </example>
  <example>
    <input>[example input 2]</input>
    <output>[example output 2]</output>
  </example>
</examples>

Now apply this exact pattern to: [actual input]
```

**Rules:**
- 2 to 5 examples is the sweet spot. More rarely helps and wastes tokens.
- Examples must include edge cases, not just easy cases.
- Use XML tags to wrap examples — Claude parses XML reliably.
- If you have been re-prompting for the same formatting correction twice, switch to few-shot instead of rewriting instructions.

---

## Template G — File-Scope

*Use for Cursor, Windsurf, GitHub Copilot, and any AI that edits code inside a codebase. The most common failure mode here is editing the wrong file or breaking existing logic — this template prevents both.*

```
File: [exact/path/to/file.ext]
Function/Component: [exact name]

Current Behavior:
[What it does now — one sentence]

Required Change:
[What it must do after — one sentence]

Constraints:
- Do not modify any other file
- Do not change the function signature
- Do not alter existing error handling
- [Add any other do-not-touch rules]

Done When:
[Binary pass condition — e.g., "The function returns null instead of throwing when user is undefined"]
```

---

## Template H — ReAct + Stop Conditions

*Use for Claude Code, Devin, Codex, and any autonomous coding agent. These tools loop without stop conditions and over-build without scope boundaries.*

```
Objective:
[Outcome in one sentence — what done looks like]

Scope:
- You may read and edit: [list of files or directories]
- You may NOT touch: [explicit do-not-touch list]
- You may NOT install new packages without confirmation

Steps:
1. [First discrete action]
2. [Second discrete action]
3. [Continue as needed]

Stop Conditions:
- Stop after completing Step [N]. Do not proceed further without confirmation.
- If any step fails after 2 attempts, output the error and stop.
- Do not refactor, rename, or restructure anything outside the stated scope.

Checkpoint Output:
After each step, output: [STEP DONE: brief description of what was completed]

Done When:
[Exact binary condition — e.g., "All tests in /tests/auth pass with zero failures"]
```

---

## Template I — Visual Descriptor

*Use for Midjourney, DALL-E, Stable Diffusion, Sora, and any image or video generation AI. Comma-separated descriptors outperform prose for most visual tools.*

**For image generation:**
```
[subject], [action/pose], [setting], [lighting], [mood/atmosphere], [style], [technical spec]

negative: [what to exclude — quality, style, and anatomy failures]
--ar [aspect ratio] --v [version] --style [style flag if applicable]
```

**For video generation (Sora, Runway, Kling):**
```
[Shot type]: [subject and action], [camera movement], [setting], [lighting], [mood], [duration], [style reference]
```

**Rules:**
- Subject and key visual anchors go first — they weight highest
- Lighting and mood anchor the emotional register — include both
- Always include a negative prompt for diffusion models
- Lock aspect ratio and model version for reproducibility

---

## Template J — Reference Image Editing

*Use when the user has an existing image and wants to edit or extend it using an AI image tool.*

```
Reference image: [describe what the reference image shows]

Edit instruction: [exactly what to change — be specific about location and nature of the edit]

Preserve: [what must stay identical — colors, face, composition, background]

Do not change: [explicit list of elements to leave untouched]

Style match: [if a style reference is provided, describe it]
```

---

## Template K — ComfyUI

*Use for ComfyUI node-based workflows where the output is a workflow JSON or a node configuration, not a prompt string.*

```
Workflow goal: [what the final image or output should be]

Input nodes:
- Checkpoint: [model name]
- LoRA: [lora name, weight] (if applicable)
- ControlNet: [type, weight, image source] (if applicable)

Positive prompt:
[comma-separated descriptors]

Negative prompt:
[comma-separated exclusions]

Sampler settings:
- Sampler: [DPM++ 2M Karras / Euler a / etc.]
- Steps: [20-30 recommended]
- CFG scale: [7 standard, lower for more creative]
- Size: [width x height]

Output: [image file format and save node type]
```

---

## Template L — Prompt Decompiler

*Use when the user pastes a prompt and wants to understand it, adapt it for a different tool, or split it into a sequence.*

Steps to apply:
1. Label each section of the original prompt (role, task, context, format, constraints, examples)
2. Identify which patterns from patterns.md it triggers (silently)
3. Output: the deconstructed prompt with section labels, a 1-line assessment of what it does well and what it wastes, and the adapted or split version

---

## Template M — Current Claude Task Brief

*Use for complex, multi-step, or agentic tasks on current Claude models (Claude 5, Opus 5, Sonnet 5, Haiku 4.5, Fable 5). Optimized for adaptive thinking and agentic execution.*

```xml
<context>
[Project state, tech stack, prior decisions, and any constraints the model needs before starting]
</context>

<task>
[Precise outcome — what done looks like. Use active verbs. One sentence if possible.]
</task>

<constraints>
- [Hard constraint 1]
- [Hard constraint 2]
- [Scope limit: do not touch X]
- [Approval boundary: confirm before Y]
</constraints>

<output_format>
[Exact structure, length, and format of the response — code block, prose, JSON, list, etc.]
</output_format>

<done_when>
[Binary pass condition — e.g., "All existing tests pass and the new endpoint returns 200 with the correct schema"]
</done_when>
```

**Notes for current Claude models:**
- Claude 5 models use adaptive thinking — do not add "think step by step" or set a thinking budget in the prompt
- For Fable 5 long-horizon work, add a `<verification>` block with interval-based checkpoint criteria
- For Opus 5, keep scope tight — it self-verifies; do not add a verifier subagent for routine work
- For Sonnet 5, state when a rule applies to every item in a list — it follows instructions literally
