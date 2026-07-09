# Story Bank — Master STAR+R Stories

This file accumulates your best interview stories over time. Each evaluation (Block F) adds new stories here. Instead of memorizing 100 answers, maintain 5-10 deep stories that you can bend to answer almost any behavioral question.

## How it works

1. Every time `/career-ops oferta` generates Block F (Interview Plan), new STAR+R stories get appended here
2. Before your next interview, review this file — your stories are already organized by theme
3. The "Big Three" questions can be answered with stories from this bank:
   - "Tell me about yourself" → combine 2-3 stories into a narrative
   - "Tell me about your most impactful project" → pick your highest-impact story
   - "Tell me about a conflict you resolved" → find a story with a Reflection

## Stories

### [Agentic AI] Building Jupiter's AI Surface — Xalts Agentic Platform Ownership
**Source:** Report #001 — Jupiter — Director of Product (AI)
**S (Situation):** Xalts needed to automate $500M+ in Fortune 500 trade and treasury workflows with no prior AI infrastructure.
**T (Task):** Design and ship an end-to-end agentic platform covering customer-facing workflows and internal employee tooling.
**A (Action):** Defined agent behavior, grounding rules, tool registry, and composition layer. Shipped internal employee tooling first to catch edge cases, then expanded to customer-facing surfaces. Worked daily with engineering to debug failures.
**R (Result):** $500M+ in transactions automated; Fortune 500 clients Tata and AM/NS onboarded; zero compliance incidents.
**Reflection:** Should have built eval infrastructure from day one — agent behavior regressions took longer to catch without it. Internal dogfooding before customer launch is non-negotiable.
**Best for questions about:** "Tell me about an AI product you built," "How do you handle production failures," "How do you balance speed and quality," "Tell me about a product you owned end-to-end"

---

### [Composition / Architecture] Multi-Bank Agent Composition — Xalts Connectivity Layer
**Source:** Report #001 — Jupiter — Director of Product (AI)
**S (Situation):** 7 global bank partners (HSBC, DBS, MUFG, others) had incompatible APIs and divergent compliance requirements that blocked multi-bank agentic workflows.
**T (Task):** Design a composition layer that let agents chain operations across banks without manual orchestration.
**A (Action):** Modeled agent-to-agent handoffs, designed a tool registry with bank-specific adapters, defined grounding rules per bank. Worked with legal/compliance to embed audit cadence into the agent release process.
**R (Result):** Integration time cut 83% (18 months → 3 months). Agents could chain multi-bank operations end-to-end. Zero compliance incidents across all bank deployments.
**Reflection:** The handoff contract between agents was the single highest-leverage decision — standardize it early or pay in debugging costs later. Compliance is not a blocker if designed in from day one.
**Best for questions about:** "Tell me about a complex technical architecture decision," "How do you handle compliance in product design," "Tell me about a time you reduced complexity"

---

### [0→1 Builder] PlanMyRounds — Solo Founder Execution
**Source:** Report #001 — Jupiter — Director of Product (AI)
**S (Situation):** Healthcare scheduling was entirely manual across hospitals. As a solo founder, there was no team, no playbook, no existing product.
**T (Task):** Build a scheduling engine that meaningfully reduced roster creation effort, then validate with real hospitals.
**A (Action):** Ran customer discovery with doctors and hospital admins; designed the scheduling engine (availability, leave, fairness, burnout, compliance); led development end-to-end; handled onboarding personally.
**R (Result):** 10+ hospitals onboarded including CMC Vellore. Monthly roster creation reduced by 70–90%. Platform live and used in production.
**Reflection:** Being fully accountable taught me which product decisions actually matter. I'd invest in the AI scheduling layer earlier — it's the moat. Would bring in a part-time engineer sooner to accelerate the technical layer.
**Best for questions about:** "Tell me about something you built from scratch," "Tell me about a time you had no resources," "What's your biggest personal achievement," "Why should I believe you can build without a team"

---

### [Team Building] Klub — First PM Hire to 10-Member Product Team
**Source:** Report #003 — Navi — Group Product Manager
**S (Situation):** Joined Klub as the first PM hire at pre-seed. No PM team, no product process, no templates.
**T (Task):** Build the product team from scratch while continuing to own all product areas.
**A (Action):** Hired 3 PMs and 6 designers over 18 months; instituted sprint cadence, roadmap rituals, and PM templates; ran weekly 1:1s explicitly tied to individual career growth plans.
**R (Result):** 10-member Product & Design team fully operational. Launched 3 major product lines in parallel. $4M facilitated in year one.
**Reflection:** Over-hired before the onboarding structure was in place — some early hires needed more scaffolding than I provided. Now I set a 30/60/90 onboarding plan for every new PM before their first day.
**Best for questions about:** "Tell me about building a team," "How do you mentor junior PMs," "Have you managed PMs before," "Tell me about scaling a product org"

---

### [Consumer Product] Klub Patrons App — B2C Financial Product at Volume
**Source:** Report #003 — Navi — Group Product Manager
**S (Situation):** Klub's primary product was B2B (brand financing). Capital deployment was slow because the investor side (supply) was underdeveloped.
**T (Task):** Build a consumer-facing investor product that would unlock supply-side liquidity.
**A (Action):** Designed the Patrons app from discovery through launch — simplified investment discovery, one-tap participation, portfolio visibility. Mapped the full investor journey from sign-up to repeat investment.
**R (Result):** 5,000+ active investors across 300+ rounds; 700+ investments; transaction velocity up 60%; ₹10M+ in capital managed through the app.
**Reflection:** Should have shipped this 3 months earlier — the B2C flywheel on the supply side was the unlock the business needed, and we prioritized brand-side features first. The consumer product drove more growth per feature than anything on the B2B side.
**Best for questions about:** "Tell me about a consumer product you built," "Tell me about a product that drove growth," "How do you think about two-sided marketplaces," "Tell me about a bet that paid off"

---

### [Data-Driven] Klub Underwriting Automation — 85% Manual Workflow Eliminated
**Source:** Report #004 — Tamara — Sr PM Banking Product
**S (Situation):** Klub's manual underwriting process was the primary growth bottleneck — every new financing deal required hours of manual data review.
**T (Task):** Automate underwriting at scale without degrading risk quality or compliance standards.
**A (Action):** Identified 10+ data sources (banking APIs, revenue platforms, payment processors); built integrations; designed automated scoring model fed by real-time data; ran a parallel period to validate against manual decisions before full rollout.
**R (Result):** 85% of underwriting automated. $10M+ portfolio managed through the automated system. Deal velocity increased significantly without any compliance incidents.
**Reflection:** Data coverage quality determines automation quality — the lesson was to map data gaps and edge cases before committing to automation timelines, not after the system is built.
**Best for questions about:** "Tell me about a time you improved operational efficiency," "How do you approach automation," "Tell me about a data-driven product decision," "How do you manage risk in product decisions"

---

### [First Principles] Spydra Tokenization — Enterprise Blockchain Without the Blockchain
**Source:** Report #004 — Tamara — Sr PM Banking Product
**S (Situation):** Enterprise clients (Raymond Retail, global banks) needed blockchain-based asset tokenization but had no blockchain expertise internally — and no appetite to acquire it.
**T (Task):** Build a low-code tokenization platform that non-technical operators could use for real workflows, not just demos.
**A (Action):** Started from the operator outcome ("I need to track this asset and its ownership") rather than the technology ("here is how blockchain works"). Designed abstraction layers that hid chain complexity; built UX backward from operator needs; validated every step with operators rather than engineers.
**R (Result):** Raymond Retail: $121M/year supply chain savings and counterfeit reduction. Turkey's first bank-secured tokenization completed in 3 weeks. Multiple global bank POCs completed.
**Reflection:** "First principles" in practice means resisting the temptation to explain the technology and instead asking what outcome the user is trying to achieve. Starting from user outcomes instead of technical architecture saved weeks of rework.
**Best for questions about:** "Tell me about a complex technical product you made simple," "How do you approach first-principles thinking," "Tell me about a fast delivery," "How do you build for non-technical users"

---

### [Eval Framework] Xalts Agent Failure Triage → Path to Eval Infrastructure
**Source:** Report #005 — G-P — Principal PM Agentic AI Platform
**S (Situation):** Post-launch agent failures in live Fortune 500 workflows were surfacing without structure, and G-P-style evaluation infra (golden datasets, trace analysis, regression suites) didn't exist.
**T (Task):** Build a feedback loop that caught and resolved agent failures within hours — and recognize what a mature eval framework would look like.
**A (Action):** Set up direct feedback channel with client ops teams; personally triaged agent failure logs daily; worked with engineering on same-day resolution for critical failures. Documented retrospectively what a proper eval framework would have prevented.
**R (Result):** Zero client escalations after the feedback loop. Clear articulation of what eval infra should have been built earlier: golden datasets per workflow type, trace-level regression testing, and human review queues for low-confidence outputs.
**Reflection:** Real-time triage is not a substitute for eval infra. Knowing the gap is the first step; the next role is where I build the system rather than the workaround.
**Best for questions about:** "Tell me about AI quality and evaluation," "How do you handle production AI failures," "What would you build differently in your AI platform," "Do you have experience with LLMOps"

---

### [Feedback Loop] Enterprise Agent Failure Triage — Xalts Fortune 500 SLA
**Source:** Report #001 — Jupiter — Director of Product (AI)
**S (Situation):** Post-launch agent failures in live Fortune 500 workflows were surfacing without a clear triage process, creating risk of client escalation.
**T (Task):** Implement a feedback loop that caught and resolved agent failures within hours, not days.
**A (Action):** Set up direct feedback channel with client ops teams; personally triaged agent failure logs daily; worked with engineering on same-day resolution for critical failures.
**R (Result):** Zero client escalations to leadership after the feedback loop was established. Client confidence strengthened.
**Reflection:** Real-time feedback from enterprise clients is achievable, but requires a dedicated failure surface and a PM who owns triage personally — not just monitors a dashboard.
**Best for questions about:** "How do you handle production issues," "How do you maintain client trust," "Tell me about a time you moved fast to fix a problem"
