# AI-assisted coding round: prep guide (Educative problems)

> **Important: problem text is mostly missing.** educative.io could not be reached from the environment this guide was researched in (DNS was blocked, and the pages may also need a login). Only the **Word Guessing Game** has stage text, taken from the user's own paste. For the other 9 problems, the stage titles and task text are marked `[not found]` in [problems.md](problems.md). Open each problem on Educative and fill them in by hand.

Files:
- [problems.md](problems.md): every problem in the same format as the Educative page, with inference clearly labelled.
- [word_guessing_game/solution.py](word_guessing_game/solution.py): a runnable reference sketch (correct compare, `Hints.possible_answers`, optimized cached version, self-test).
- [SOURCES.md](SOURCES.md): sources and the claim-by-claim verification log.

How to read the tags: `[S#]` points to [SOURCES.md](SOURCES.md). **(approx)** means the claim came from a search summary that merged several pages, so it can't be tied to a single URL. **(general knowledge, unsourced)** means our own advice, not from a source. None of the sources was fetched directly; all of them were seen only through search-result summaries and quotes. No company has published an official grading rubric.

---

## 1. Round format (from the user's Educative paste)

- A problem has up to 3 stages: **Fix a bug → Build a feature → Optimize**, 20 min each. The stages build on each other in one codebase. (Game Leaderboard paste: "Up to 80 min in all: each stage's time, added up". 3 × 20 = 60, so the 80-minute total is left as pasted, unexplained.)
- Educative uses two AI modes [user-provided]:
  - **AI guided**: "Helps you understand the code, error messages, and test results, and points you to where to look. It won't write code for you."
  - **AI assisted**: "Helps you understand the code and work through problems, and writes code when you ask. Check any code it gives you before using it."
- The format differs by company. The Word Guessing Game listing says "Resumes in Atlassian's format" and "Last result (Amazon's format): 0 of 1 stage cleared". Educative's marketing page says each company decides which of its stages allow AI [S1], and describes Amazon's bug-fix assistant as one that explains but won't write code [S1]. **Check which mode each stage uses before you start.**
- Outside Educative, Meta's real round is reported (by candidates) as about 60 min in a multi-file CoderPad environment, with phases of bug fix, extend, then optimize. About 5 to 6 min go on orientation, leaving about 30 to 40 min of real coding [S4]. The 60-min / CoderPad detail is (approx). Meta's only official prep is a practice session in the same tool [S20].

## 2. What the interviewer wants (verified claims)

| Claim | Source | Status |
|---|---|---|
| Meta grades four reported axes: problem solving, code quality, verification, communication. These are the same as in its non-AI rounds | [S3] | verified |
| "Should use AI, but need to show you understand the code" | [S3] | verified |
| Interviewers may ask you to explain AI-written code | candidate-reported (approx) | loosely backed |
| Using AI is optional. You are judged on understanding, not on how much you prompt | [S10] | verified |
| Shopify: candidates who had the AI write all the code still passed when they were clearly directing it and could explain what it produced | [S8] | verified |
| Canva looks for: knowing when and how to use AI, finding and fixing issues in AI-generated code, and making sure output meets production standards | [S14] via secondary write-ups | backed indirectly |
| Read and run the existing tests during orientation. Meta candidates said skipping the reading was their biggest regret | [S2], [S4] | verified |
| Clear, readable code matters even if the AI's version works | [S8] | verified |
| AI code tends to handle "what makes the example case work", not the general case, so test edge cases | [S13] | verified |
| Interviewers can see your prompts and the AI's replies (transcripts, session replay, live observation) | [S11], [S15] | verified |
| HackerRank advises interviewers to watch the moments when the AI's suggestion is wrong | [S15] | verified |

## 3. Per-stage playbook

### Stage 1: Fix a bug (may be AI guided: the AI explains, you type)
- Orient first: skim the files, read the tests, and run them [S2].
- Reproduce the bug with the smallest failing case. Diagnose it yourself before asking the AI for a fix. Fix the root cause. Run the failing test, then the whole suite, then read your diff [S17 (approx)].
- In guided mode, use the AI to explain code and errors and to point you to where to look [S1].
- Change one thing at a time and be ready to say why it is correct [S17 (approx)].

### Stage 2: Build a feature (AI assisted)
- Restate the requirement and ask clarifying questions. (General good practice. The Canva-specific claim that strong candidates did this is (approx); no source was confirmed.)
- Decompose the work yourself and prompt one step at a time. Treat the AI as a "fast but careless junior engineer" [S6], [S5].
- Write failing tests first where you can and give them to the AI as targets. Be wary of AI-written tests: they can share the code's blind spots and test the implementation rather than the behavior [S7], [S13].
- Run the code after each meaningful generation. If a prompt misses, rephrase once with more detail, then write the code yourself [S5].
- Match the existing code style and structure (general knowledge, unsourced).

### Stage 3: Optimize
- State the current time and space complexity. Larger, tiered test inputs are used to expose slow code [S4].
- Find the real bottleneck, which is usually the algorithm, not constants (general knowledge, unsourced).
- Measure (time or count operations) before rewriting [S18] (weak: a general optimization guide, not interview advice).
- Re-run every correctness test after optimizing. A fast but wrong answer fails (general knowledge, unsourced).
- Don't let the AI rewrite large sections without checking that behavior is unchanged (general knowledge, unsourced).

## 4. AI-usage red flags
- Pasting AI output you can't explain. Reported as the most common red flag (approx).
- Pasting AI output silently, which hurts your communication score [S10].
- Treating the AI as a full solution generator. Called the "biggest mistake" on igotanoffer's Meta **ML engineer** interview page, not its AI-coding page [S10b].
- Trying to prompt your way to the solution [S3].
- Accepting AI fixes that use `any` to silence type errors [S7]. Also be wary of fixes that delete or weaken tests, hardcode values, or swallow exceptions. These three are (approx): they came from a merged search summary, and a targeted search did not confirm them.
- Prompting the AI for a one-line edit you could type in 30 seconds [S5].
- Using tools the invitation does not allow. The rules vary by company, so read the invite [S21], [S1].

## 5. During-the-round checklist
Start (about 5 min)
- [ ] Check each stage's mode: AI guided (explains only) or AI assisted (writes code) [user-provided], [S1].
- [ ] Skim the files, read the tests, run them [S2].
- [ ] Say aloud what the code does and your plan [S3].

Fix a bug
- [ ] Reproduce the bug with the smallest failing test and read the error yourself [S17 (approx)].
- [ ] Form a hypothesis first, then use the AI to explain or confirm it [S1].
- [ ] Fix the root cause. Don't touch the tests [S17 (approx)].
- [ ] Run the failing test, then the full suite, then read the diff [S17 (approx)].

Build a feature
- [ ] Restate the requirement, then plan the steps [S6].
- [ ] Outline tests first [S7]. Prompt in small steps [S5].
- [ ] Read, run and explain every generated piece [S5].
- [ ] Clean up for readability and add edge-case tests [S8], [S13].

Optimize
- [ ] State the complexity and use the large inputs to find the slow part [S4].
- [ ] Propose a better algorithm or data structure and explain the trade-off (general knowledge, unsourced).
- [ ] Re-run every correctness test (general knowledge, unsourced).

Throughout
- [ ] Narrate. Say why you accept or reject each AI suggestion [S10].
- [ ] Reprompt at most once, then write it yourself [S5].
- [ ] Watch the clock and leave time to verify (general knowledge, unsourced).

## 6. Problem index

| # | Problem | Difficulty | Stages · min · files | Status |
|---|---|---|---|---|
| 1 | Word Guessing Game | easy | 2 · 60 · 6 | **Details known** (user paste). Stage-count discrepancy flagged; second bug [not found] |
| 2 | Game Leaderboard | easy | 3 · 80 · 8 | Format known (user paste); stage text [not found] |
| 3 | URL Shortener | easy | 3 · 80 · 6 | [not found] |
| 4 | Banking System | medium | 3 · 80 · 9 | [not found] |
| 5 | Event Ticketing | medium | 3 · 80 · 9 | [not found] |
| 6 | Meeting Scheduler | medium | 3 · 80 · 7 | [not found] |
| 7 | LRU Cache | medium | 3 · 80 · 6 | [not found] |
| 8 | Letter Tiles | hard | 3 · 80 · 7 | [not found] |
| 9 | Warehouse Robot | hard | 3 · 80 · 8 | [not found] |
| 10 | Car Service Garage | hard | 3 · 80 · 7 | [not found] |

The 9 non-Word problems need their stage text filled in by hand from Educative.
