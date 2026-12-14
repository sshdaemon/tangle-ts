# tangle-ts

<img src="docs/logo.png" alt="tangle-ts" width="150">

Complexity and logic-smell checks on the lines a change touched, for TypeScript projects. It reports a function only when the change made it harder to follow, and flags code that is almost always a mistake (`x === x`, a condition repeated in an `else if`, branches that all do the same thing) wherever it lands on a changed line.

A local tool for reviewing changes with a person or an agent. Nothing is installed into or written inside the project: oxlint and `eslint-plugin-sonarjs` are pinned in this repo, and reports go to `~/.tangle/`.

## What it does

1. Takes a change: the checkout's diff against a base, a change list file, or explicit files and line ranges.
2. Drops files that hold no logic (declarations, migrations, generated code, stories) by configurable patterns. Specs get the bug rules only.
3. Lints the files as they are now and as they were at the merge base, with an oxlint config that turns on only the rules below.
4. Maps every hit to its enclosing function (`Class.method`, `outer/inner`, `describe("x")/it("y")`).
5. Reports a size finding when a function that overlaps the change is new, crossed a limit, or got worse; reports a bug or shape finding when it hits a changed line.
6. Writes `report.md` and `report.json`.

## Rules

Size (one finding per function, only when worse than before):

- `sonarjs/cognitive-complexity`: how hard a function is to read; nesting costs more than flat branches. Limit 15.
- `sonarjs/nested-control-flow`: `if`/`for`/`while`/`switch`/`try` nested more than 3 deep.
- `sonarjs/expression-complexity`: a boolean expression with more than 3 conditional operators.
- `sonarjs/no-nested-conditional`: a ternary inside a ternary.

Bug (every hit on a changed line): `no-identical-expressions`, `no-identical-conditions`, `no-all-duplicated-branches`, `no-duplicated-branches`, `no-gratuitous-expressions`, `no-inverted-boolean-check`, `no-identical-functions`, `no-invariant-returns`, `no-redundant-assignments`, `no-unused-collection`.

Shape (every hit on a changed line, or on a line that makes the shape such as a condition reading the flag, `low`, category `design`; tangle finds these from the syntax itself, and only in public methods and exported functions for the first two):

- `tangle/selector-parameter`: a boolean parameter, or a destructured option with a `true`/`false` default, that the body only branches on. Split the method instead. A boolean that is stored or passed on is fine.
- `tangle/callback-in-options`: an optional callback mixed into an options object with other options. A required callback, as in an execute-around method, is fine. With an interface or type alias in the same file, adding the callback there counts as a change to the method.
- `tangle/result-out-of-closure`: a `let` assigned inside a callback passed to an awaited call, to get a result out. Return it from the callback instead. Accumulators and event handlers are fine.

Performance (every hit on a changed line, or when the loop's head changed, `low`, category `performance`; found from the syntax like the shapes):

- `tangle/lookup-in-loop`: `others.find((o) => o.id === item.id)` inside a loop over `items`, or the same with `filter`, `some`, `every` or `findIndex`. The outer list is searched again for every element; build a Map or a grouping once before the loop and look up by key. A search of the element's own data, of a list built inside the loop, or one that does not use the loop's element is fine. tangle cannot see list sizes, so a small list may be fine too.

## Use

```bash
npm install
node bin/tangle.js diff                         # this checkout against the base, including uncommitted work
node bin/tangle.js diff --base origin/main --committed
node bin/tangle.js diff --base <sha>^ --head <sha>   # a squash-merged commit, whatever is checked out
node bin/tangle.js changes --out changes.json   # write the change list
node bin/tangle.js diff --changes changes.json  # check exactly the files and lines in a list
node bin/tangle.js files src/a.ts:10-40 src/b.ts [--base origin/develop]
node bin/tangle.js accept tg-1a2b3c4d5e --reason "flat switch, reads fine"
node bin/tangle.js unaccept tg-1a2b3c4d5e
```

Options: `--repo`, `--base`, `--changes`, `--committed`, `--head`, `--out`, `--reason`, `--quiet`. `node bin/tangle.js --help` lists them. `files` without `--base` reports every hit in range instead of comparing.

Needs Node 22.18 or later (the CLI runs the TypeScript sources directly) and `git`.

## Change list

The `--changes` file is shared with weakspot-ts: the same JSON, read by both tools, so they look at the same lines.

```json
{
  "repo": "/abs/path/to/repo",
  "base": "origin/develop",
  "head": "working-tree",
  "files": [
    { "path": "src/x.service.ts", "status": "modified", "ranges": [[12, 40], [88, 91]], "removedLines": true },
    { "path": "src/y.ts", "status": "renamed", "oldPath": "src/old-y.ts", "ranges": "whole", "removedLines": false },
    { "path": "src/x.spec.ts", "status": "modified", "ranges": [], "removedLines": true }
  ]
}
```

`head` says where files and ranges come from: a commit (files are read from that commit through git), or `"working-tree"` (files on disk, uncommitted work included; the merge base is taken from HEAD). `tangle changes` writes `"working-tree"`, or the commit with `--committed` or `--head <commit>`. `ranges` are inclusive lines of those files, or `"whole"`. `removedLines` says whether the diff removed any line of the file: a file whose change only removes lines (a deleted test) is listed with `"ranges": []`, which tangle skips and weakspot-ts counts as a changed spec. Lists without `removedLines` stay valid. The before version is read at `merge-base(base, head)`.

## Configure

Per-project settings live outside the project, in `~/.tangle/repos/<repo>.json`, where `<repo>` is the origin remote's name (so worktrees share the main checkout's settings), or the main checkout's folder name without a remote. See [config/example.json](config/example.json). Keys: `base`, `skip` (regexes on the repo-relative path), `specs` (`bugRules`, `skip` or `all`), `thresholds`, `raiseAt` (a size finding is medium when its score rose by at least this much, otherwise low; new code rises from zero), `oxlint` (a different oxlint binary).

## Accepting findings

`accept` records finding ids with a reason in `~/.tangle/repos/<repo>.accepted.json`, next to the settings and outside the project. Later runs move those findings from `findings` to `accepted` in `report.json`, list them with their reason under "Accepted" in `report.md`, and leave them out of the finding counts. Because ids follow the code, an accepted finding comes back as a new one when its function (or, for module-level code, its file) changes. `unaccept` drops ids again, and changes nothing if any of them was not accepted. When one of the last 20 reports under `~/.tangle/runs/<repo>/` has the id, its rule and place are stored with it.

## Reading a report

- Size findings carry `score` (cognitive and expression complexity: highest before and after) or `count` (places over the limit before and after). `before` is null for new code.
- Finding ids hash the repo, file, rule and function name plus the function's text (size findings; the whole file's text for module-level code) or the flagged lines (bug findings), not line numbers, so a finding keeps its id when code moves.
- Complexity that moves between functions reads as new: logic pulled out of a callback into its method shows the method going from 0 to the callback's old score.

## Limits

- sonarjs rules that need type information do not run under oxlint, and neither do rules built on ESLint's code path analysis (`no-dead-store`). They are left out.
- Functions are matched between versions by name; a rename makes the function look new.
- Unnamed callbacks are numbered in order (`<map callback>`, `<map callback>#2`). Adding one before others shifts the numbers, so an edited callback can be compared with a different one from the base.
- `--base <sha>^` names the first parent, so on a merge commit `--head <sha>` checks everything the merge brought in.
- A file that does not parse is skipped with a warning; when only its before version does not parse, it is reported without comparing.

## With a review loop

The [fresh-eyes](https://github.com/sshdaemon/workbench) review loop runs tangle as its static check every round and hands the report to its reviewer; findings left as they are get accepted with the ledger entry as the reason. Its [profile recipes](https://github.com/sshdaemon/workbench/blob/main/plugins/fresh-eyes/PROFILE.md#recipes) have the commands to set it up.

## Develop

```bash
npm run lint          # oxlint, rules in .oxlintrc.json
npm run spec -- validate --all --strict   # needs Node 22.22+
npm run typecheck
npm test              # Vitest
```

Behaviour is specified in [openspec/specs](openspec/specs), one folder per capability, with scenarios written so that each maps to a test. Planned work sits in [openspec/changes](openspec/changes) until it is merged; archiving a change merges its spec changes into the specs. The specs use [OpenSpec](https://github.com/Fission-AI/OpenSpec), pinned as a dev dependency. OpenSpec sends anonymous usage stats on local runs unless `OPENSPEC_TELEMETRY=0` is set.

Pull requests run lint, spec validation and the tests on Node 22 and 24, then tangle and [weakspot-ts](https://github.com/sshdaemon/weakspot-ts) (pinned to a commit) on the changed lines. Their reports go to the job summary and a build artifact and do not fail the build.
