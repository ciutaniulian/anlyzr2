# Product Marketing Context

**Document version:** v1
**Last updated:** 2026-09-20

## Product Overview
**One-liner:** The business validation operating system that turns uncertain startup ideas into logged customer evidence and objective build/pivot verdicts.
**What it does:** Analyzr guides founders and product builders through a disciplined validation loop: decomposing ideas into falsifiable hypotheses, gathering empirical customer signals, running structured demand experiments, and calculating mathematical validation verdicts. It distinguishes real-world observed evidence from AI opinions and prevents founders from wasting months building products nobody wants.
**Product category:** Business Validation Software / Idea Validation & Growth Experimentation OS
**Product type:** B2B SaaS / Web Application
**Business model:** Freemium SaaS with tiered subscription credits (Free @ $0, Builder @ $29/mo, Pro @ $79/mo, Team @ $199/mo).

## Target Audience
**Target companies:** Solo founders, pre-seed and seed-stage startups, venture studios, dev agencies, and small business operators.
**Decision-makers:** Technical founders, indie hackers, product builders, VP of Product / Innovation Leads at studios.
**Primary use case:** Objectively validating willingness-to-pay and market demand for new software or venture ideas before writing production code.
**Jobs to be done:**
- Deconstruct an ambiguous business idea into testable, falsifiable assumptions and riskiest hypotheses.
- Run low-cost demand experiments (landing pages, smoke tests, buyer interviews, pre-sales) and log corroborated evidence.
- Render an evidence-grounded verdict (Build, Test More, Pivot, Pause, or Stop) backed by audit provenance rather than founder bias.
**Use cases:**
- *Solo Developer / Indie Hacker*: Has multiple side-project ideas; needs to objectively score customer demand and commit to the one with genuine purchase intent.
- *Early-Stage Startup Founder*: Preparing a pitch or deciding whether to build a pivot feature based on verified market signals.
- *Venture Studio / Agency*: Running parallel concept sprints across multiple candidate ventures with audit logs and branch comparisons.

## Personas
| Persona | Cares about | Challenge | Value we promise |
|---------|-------------|-----------|------------------|
| **The Technical Solo Founder** | Not wasting 6 months building an MVP in isolation that gets zero users. | Tendency to immediately open an IDE and code features instead of talking to buyers and testing willingness to pay. | A structured guardrail and fast validation tests that prove traction before writing code. |
| **The Product Lead / Venture Builder** | Governance, objective decision gates, and reproducible evidence across multiple project branches. | Stakeholder subjective opinions, "sycophantic" LLM cheerleading, and scattered evidence across spreadsheets. | An empirical evidence ledger, decision provenance, and automated audit trails. |
| **The Agency / Growth Operator** | Fast turnaround, client-ready validation verdicts, and custom domain landing test deployments. | Proving demand rigorously without incurring heavy custom dev overhead for every client idea. | Instant hosted validation landing pages (/v/:slug), CNAME routing, and automated conversion tracking. |

## Problems & Pain Points
**Core problem:** Builders spend months and thousands of dollars developing products based on unverified assumptions, only to launch to silence because no real customer actually wanted or was willing to pay for the solution.
**Why alternatives fall short:**
- *AI Chatbots & Generative Pitch Generators*: Sycophantic by design; asking ChatGPT "Is this idea good?" yields polite encouragement, not market validation.
- *Static Spreadsheets & Notion Templates*: Fragmented, lack validation logic, offer no built-in experimentation tools or objective confidence scoring.
- *Analytics & Feature Dashboards (PostHog, Mixpanel)*: Only useful *after* you have an instrumented live product with users, not for pre-build zero-to-one validation.
**What it costs them:** 3 to 9 months of engineering effort, thousands of dollars in runway, and missed opportunities on viable business models.
**Emotional tension:** Fear of wasting time building a failure, anxiety of public rejection at launch, confusion over whether negative feedback means "pivot" or "market harder".

## Competitive Landscape
**Direct:**
- *IdeaCheck / Preflight*: Generates surface-level market summaries; falls short by relying on static scraped data rather than guiding active demand experiments and branch iterations.
- *Validation Board (Manual canvases)*: Good conceptual framework, but falls short because physical or static Miro boards lack automated evidence scoring, hosted landing experiments, and durable decision logs.
**Secondary:**
- *Typeform / Carrd / Webflow + Zapier stack*: Founders manually stitch landing pages, forms, and sheets; falls short due to high setup friction, lack of hypothesis tracking, and no unified confidence score.
- *AI Startup Generators*: Generate fake landing pages and boilerplate code with zero focus on empirical customer signals.
**Indirect:**
- *Gut instinct / "Just build it" mindset*: Immediate coding without validation; falls short with a ~90% startup failure rate due to lack of market need.

## Differentiation
**Key differentiators:**
- **Evidence Over AI Opinions**: Hard distinction between synthetic/inferred AI hints and verified, corroborated, observed external market signals.
- **Five-Step Operating Loop**: Systematic `Hypothesis -> Evidence -> Experiment -> Result -> Decision` state machine.
- **Decision Provenance & Branching**: Allows branching an idea (e.g., B2B vs B2C, SMB vs Enterprise) and tracking the exact historical rationale for every pivot.
- **Instant Experiment Infrastructure**: Integrated falsifiable hypothesis builder, hosted validation landing pages (/v/:slug), and MCP cloud relay support for AI agent pair programming.
**How we do it differently:** Rather than telling founders what they want to hear, Analyzr acts as an adversarial, objective validation partner that actively hunts for fatal assumptions.
**Why that's better:** Founders build with clarity and confidence, or kill bad ideas early with minimal capital loss.
**Why customers choose us:** Clean Apple-grade interface, rigorous scientific approach to entrepreneurship, and zero-bullshit evidence grading.

## Objections
| Objection | Response |
|-----------|----------|
| *"Can't I just ask ChatGPT or Claude if my idea is good?"* | LLMs will validate almost any concept politely. Analyzr forces you to confront real customer behavior: signups, pre-orders, and observed friction. |
| *"I already know my market, I don't need a framework."* | Even seasoned founders succumb to confirmation bias. Analyzr gives you a defensible evidence ledger that investors and team members can verify. |
| *"Is this just a landing page builder?"* | No. The landing page is just one of many empirical experiment types. Analyzr manages the entire lifecycle: hypothesis decomposition, risk ranking, evidence synthesis, and build/pivot verdicts. |

**Anti-persona:**
- Hobbyists looking for a 1-click "make money online" AI generator with no desire to talk to customers or run real tests.
- Enterprise corporate teams looking for annual multi-million dollar strategy consulting slide decks.

## Switching Dynamics
**Push:** Frustration with spending months coding in isolation only to get zero users on Product Hunt or Hacker News; fatigue from messy Notion docs that don't lead to decisions.
**Pull:** The relief of knowing within 7 days whether an idea has real traction; having an objective scorecard and clear next step (build vs pivot).
**Habit:** Opening VS Code / Cursor immediately and building features first; relying on gut feelings and friends' polite compliments.
**Anxiety:** "What if my idea gets invalidated and I have to give up?" (Reframe: Invalidating early saves 6 months of your life to work on an idea that actually wins).

## Customer Language
**How they describe the problem:**
- *"I spent four months building this and literally nobody signed up."*
- *"I keep getting analysis paralysis trying to figure out which feature to build first."*
- *"AI keeps telling me all my ideas are brilliant, but I can't get anyone to pay."*
**How they describe us:**
- *"Analyzr is like a truth serum for startup ideas."*
- *"It forced me to test willingness to pay before writing a single line of backend code."*
**Words to use:**
- Empirical evidence, falsifiable hypothesis, fatal assumption, validation verdict, observed signal, decision provenance, operating loop.
**Words to avoid:**
- "Magic AI business generator", "Get rich quick", "Guaranteed success", "Automated startup in a box".
**Glossary:**
| Term | Meaning |
|------|---------|
| **Validation Loop** | The 5-stage progression: Hypothesis -> Evidence -> Experiment -> Result -> Decision. |
| **Observed Evidence** | The highest-tier signal derived from actual user behavior (e.g., money committed, form submitted, interview recorded) vs synthetic AI output. |
| **Verdict** | Explicit, recorded outcome: Build, Test More, Pivot, Pause, or Stop. |
| **Branch** | An alternative positioning, target segment, or pricing model evaluated in parallel under the same business project. |

## Brand Voice
**Tone:** Objective, disciplined, empowering, professional, and rigorous.
**Style:** Direct, crisp, structured, anti-hype, evidence-oriented.
**Personality:** A world-class venture scientist or pragmatic senior product partner who cares too much about your time to let you build the wrong thing.

## Proof Points
**Metrics:**
- Cuts time-to-invalidation from 120 days of coding down to 7 days of structured demand testing.
- Tracks 5 evidence stages from candidate to observed behavioural signals.
**Value themes:**
| Theme | Proof |
|-------|-------|
| Truth over Sycophancy | Explicit UI distinction between synthetic inferences and corroborated market proof. |
| Velocity to Decision | Guided experiment templates for B2B SaaS, consumer apps, marketplaces, and agency services. |
| Complete Auditability | Versioned implementation handoffs, exportable evidence dossiers, and persistent decision history. |

## Goals
**Business goal:** Acquire active solo founders, startup builders, and venture studios, converting free workspace users to the Builder ($29/mo) and Pro ($79/mo) subscription tiers.
**Conversion action:** Launch a free workspace, enter an idea to decompose the first hypothesis, and deploy a validation experiment.
**Current metrics:** Full-stack enterprise architecture ready; live interactive workspace simulator on landing page; freemium tier with 25 initial validation credits.

## Changelog
*Newest first. One line per revision: what changed and why.*
- v1 (2026-09-20) — Initial product marketing context auto-drafted from codebase (README, PRODUCT.md, PROJECT.md, public landing page and pricing components).
