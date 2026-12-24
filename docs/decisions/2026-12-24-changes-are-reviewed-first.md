# 2026-12-24: changes to code are reviewed before a merge is asked for

Andrew chose it, for all five Crumpet apps, from a written proposal. A Claude that did not
write the change reads it with [REVIEW.md](../../REVIEW.md), a list of the mistakes that
are easy to make in apps like these. Risky parts get two reviewers and a third that tries to
prove their findings wrong.

Why: none of the last 20 merged pull requests here, leaving out Dependabot's, had a review
recorded on GitHub. In a trial on Crumpet OS, one reviewer with such a list found 7 important
problems where an ordinary review found 4.3 on average. That is one run on other code, so
whether it helps here is not known yet. After about ten reviews the list is looked at again,
and questions that never helped are taken out.
