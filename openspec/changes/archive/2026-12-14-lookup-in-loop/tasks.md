# Tasks

## 1. Rule

- [x] 1.1 Find keyed searches of outer lists inside loops from the syntax tree, with the loop head as an extra changed line
- [x] 1.2 Test: flagged and not-flagged fixtures, an outer loop's key from an inner loop, and the message

## 2. Report

- [x] 2.1 Report hits as low `performance` findings on changed lines or a changed loop head
- [x] 2.2 Test: finding fields, and a change to the loop head only
- [x] 2.3 Document the rule in the README

## 3. Checks

- [x] 3.1 npm run lint, npm run spec -- validate --all --strict, npm run typecheck, npm test, and tangle on its own diff
