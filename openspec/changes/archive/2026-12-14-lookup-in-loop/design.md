# Design

## Context

tangle already walks each checked file's TypeScript syntax tree for its shape rules and turns hits into diagnostics. The new rule is one more walk over the same tree.

## Goals / Non-Goals

**Goals:**
- Flag a keyed search of an outer list inside a loop, with no hit on a search of the element's own data or a list built inside the loop.
- Stay syntax-only, like the other shape rules.

**Non-Goals:**
- Judging list sizes. A search of three items in a loop of twenty is fine; the reviewer decides.
- `includes` and `indexOf`: without types a string and an array look the same.

## Decisions

- A loop is a `for...of` body, or the callback given first to an array iteration method (`map`, `flatMap`, `forEach`, `filter`, `reduce`, `reduceRight`, `some`, `every`, `find`, `findIndex`, `findLast`, `findLastIndex`).
- A search is `find`, `findIndex`, `findLast`, `findLastIndex`, `filter`, `some` or `every` with an inline predicate, on a list named by an identifier or a property chain (`this.items`) that no enclosing loop binds per element.
- It is keyed when the predicate holds `===` or `==` with its own element on one side and, on the other side, only names that an enclosing loop binds per element (its callback parameters, its for-of variable, or variables declared in its body). A search with no such key runs the same every time and is left out.
- The hit sits on the search call. The loop's head, the iteration method name or the for-of variable, also counts as a changed line, so wrapping an unchanged search in a new loop is reported.
- Findings are `low`, category `performance`, and follow the triage's size-rule switch like the other shape findings.

## Risks / Trade-offs

- Existing code can hold many hits, hundreds in a large codebase; only those on changed lines are reported.
- A predicate in a named function, or a key computed by a call (`o.id === keyOf(item)`), is missed. Missing a hit is preferred over a false one.

## Open questions

- Whether `includes` on a list declared in the same function as an array should count too.
