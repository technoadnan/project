# Sources and verification log

**Limitations.** No source page was fetched directly. educative.io, interviewing.io, hellointerview.com, coderpad.io and canva.dev all failed DNS from the research environment, so every source below was seen only through search-result summaries and quotes. Most sources are third-party prep sites or vendor pages. No company has published an official grading rubric. No source supports the "20 min per stage" split; that comes only from the user's Educative paste.

**Highest authority:** the user's own paste of the Educative page. It gives the "AI guided" and "AI assisted" definitions, the Word Guessing Game stage text, the Game Leaderboard format, and the problem listing.

## Sources
- **S1** https://www.educative.io/ai-assisted-coding: stage list; "each company decides which of its stages allow AI"; Amazon's bug-fix assistant explains but "won't write code for you". (The research agents did not find the "AI guided" label itself, but the user's paste shows Educative does use it.)
- **S2** https://www.hellointerview.com/learn/ai-coding/fundamentals/codebase-orientation: read the tests ("the clearest documentation") and run them.
- **S3** https://www.hellointerview.com/blog/meta-ai-enabled-coding: Meta's four axes; "Should use AI, but need to show you understand the code"; interviewers watch for candidates trying to prompt their way to the solution.
- **S4** (same page as S3, phase details): larger tiered inputs; 5 to 6 min orientation and about 30 to 40 min coding; skipping reading was candidates' biggest regret; phase 1 may include explaining existing complexity.
- **S5** https://www.hellointerview.com/learn/ai-coding/fundamentals/driving-the-ai: prompt granularity; 30-second rule; run after each generation; reprompt once.
- **S6** https://www.hellointerview.com/learn/ai-coding/fundamentals/planning-your-approach and https://www.hellointerview.com/guides/meta/e3: decompose first; one step per prompt; "fast but careless junior engineer".
- **S7** https://www.hellointerview.com/learn/ai-coding/fundamentals/verification-and-testing: failing tests first; blind spots in AI-written tests; don't accept `any`.
- **S8** https://www.hellointerview.com/blog/shopify-ai-enabled-coding: readability; all-AI code can pass if you direct it and can explain it.
- **S10** https://igotanoffer.com/en/advice/ai-assisted-coding-interview: AI use is optional; silent pasting hurts communication.
- **S10b** https://igotanoffer.com/blogs/tech/facebook-machine-learning-engineer-interview: "biggest mistake" is treating AI as a full solution generator (Meta ML engineer page; corrected attribution).
- **S11** https://codesignal.com/blog/introducing-ai-assisted-coding-assessments-interviews/: AI transcripts and session replay for hiring teams.
- **S13** https://www.techinterview.org/post/3233474913/debugging-ai-generated-code-interview/ and https://www.techinterview.org/post/3233475092/reviewing-ai-generated-code-skills/: AI code handles "what makes the example case work"; AI tests can test the implementation rather than the behavior.
- **S14** https://canva.dev/blog/engineering/yes-you-can-use-ai-in-our-interviews: Canva's three questions, seen only through secondary write-ups (e.g. https://atcevent.com/2025/11/19/how-canva-redesigned-technical-interviews-for-the-ai-era/).
- **S15** https://www.hackerrank.com/blog/how-to-interview-engineers-who-use-ai-coding-assistants/ and https://hackerrank-knowledge-base.help.usepylon.com/articles/5821380141: live observation; transcripts; watch for when the AI is wrong.
- **S17** https://www.tryexponent.com/courses/practical-coding-interviews/debugging-interviews (+ related debugging pages): reproduce, diagnose, fix, run the suite, read the diff. **Approx**: merged summary.
- **S18** https://joseeden.github.io/joeden/docs/Artificial-Intelligence/Prompt-Engineering/AI-assisted-Code-Optimization: measure before optimizing. **Weak**: a general guide.
- **S20** https://www.metacareers.com/hiring-process/: Meta's official prep is a practice session in the same tool.
- **S21** https://prachub.com/resources/atlassian-ai-assisted-coding-interview-guide-2026-repository-tasks-agent-use-and-values: check the invite for allowed tools.

Not used as evidence for problem content: non-Educative look-alikes (prachub "Word Guessing Game", algo.monster / AlgoMaster / fastprep LRU cache problems).

## Verification log

Agent 1 (the researcher) was asked to confirm the source of each claim. Its replies are below. "Approx" means its search summary merged several pages.

| # | Claim | Source used in guide | Verified by Agent 1 |
|---|---|---|---|
| C1 | Meta's four axes (problem solving, code quality, verification, communication) | S3 | yes |
| C2a | "Should use AI, but need to show you understand the code" | S3 | yes |
| C2b | Interviewers may ask you to explain AI code | candidate-reported (approx) | no: relabelled approx; S9 removed |
| C3 | AI use optional; judged on understanding | S10 | yes |
| C4 | Shopify: all-AI code can pass if you direct and explain it | S8 | yes |
| C5 | Decompose; one step per prompt; "fast but careless junior" | S5, S6 | yes |
| C6 | Read and run tests first; skipping reading was the biggest regret | S2, S4 | yes (S7 removed) |
| C7 | Reproduce, diagnose yourself, fix the root cause, run the suite, read the diff | S17 (approx) | partly: kept, labelled approx |
| C8a | Red flag: using `any` to silence type errors | S7 | yes |
| C8b | Red flag: deleting or weakening tests, hardcoding, swallowing exceptions | approx | no: targeted search didn't confirm; relabelled approx |
| C9 | Guided mode: AI explains and points where to look | S1 | yes (described for Amazon's bug-fix stage) |
| C10a | Canva's three questions | S14 via secondary | partly: relabelled "via secondary write-ups" |
| C10b | Strong Canva candidates asked clarifying questions, used AI for defined subtasks | none confirmed | unsourced: Canva attribution dropped; kept only as general practice |
| C11 | Failing tests first; AI tests share blind spots / test the implementation | S7, S13 | yes |
| C12 | Run after each generation; reprompt once; 30-second rule | S5 | yes |
| C13 | Keep code readable | S8 | yes |
| C14a | Larger tiered inputs expose slow code | S4 | yes |
| C14b | Find the bottleneck | general knowledge | unsourced: relabelled |
| C15 | Measure before rewriting | S18 (weak) | yes, weak |
| C16a | Unexplainable pasted code is the most commonly reported red flag | approx | no: S9 removed, relabelled approx |
| C16b | Silent pasting hurts communication | S10 | yes |
| C16c | "Biggest mistake": AI as full solution generator | S10b (ML engineer page) | wrong page in original: re-cited |
| C16d | Prompting your way to the solution | S3 | yes (S9 removed) |
| C17 | Interviewers see transcripts; watch when AI is wrong | S11, S15 | yes (S9 removed) |
| C18 | Check the invite; rules vary by company | S21, S1 | yes |
| C19a | AI handles "the example case"; test edge cases | S13 | yes |
| C19b | Shopify stresses edge cases | approx | no: dropped from guide |
| C20 | Meta: 5 to 6 min orientation, about 30 to 40 min coding | S4 | yes |
| C20b | Meta round about 60 min in CoderPad | approx | partly: labelled approx |
| — | Re-run tests after optimizing; watch the clock; follow existing style; avoid micro-optimizing or unchecked rewrites | general knowledge | unsourced (agreed): labelled as such |
