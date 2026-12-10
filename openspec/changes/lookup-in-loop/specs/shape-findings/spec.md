## ADDED Requirements

### Requirement: Lookup in a loop

`tangle/lookup-in-loop` SHALL flag a `find`, `findIndex`, `findLast`, `findLastIndex`, `filter`, `some` or `every` call with an inline predicate, inside a `for...of` body or an array iteration callback, on a list that no enclosing loop binds per element, when the predicate compares its own element with `===` or `==` against a value built only from names an enclosing loop binds per element. Each hit SHALL be a `low` finding with category `performance`.

#### Scenario: Keyed search of an outer list

- **WHEN** `items.map((i) => others.find((o) => o.id === i.id))` is on a changed line
- **THEN** the search is flagged once, at `others.find`

### Requirement: Searches that are not lookups

A search of the element's own data, of a list declared inside the loop, a search whose predicate does not read the loop's element, and a search outside any loop SHALL NOT be flagged.

#### Scenario: Element's own data and unkeyed searches

- **WHEN** a loop searches `line.parts`, a list declared inside the loop, or `lines` with a predicate that does not read the loop's element
- **THEN** nothing is flagged

### Requirement: Loop head counts as the lookup

A change on the line of the loop's head SHALL count as a change to the lookup, which stays at the search call.

#### Scenario: Loop head changed

- **WHEN** a change touches only the line with `.map((x) =>` around an unchanged keyed search
- **THEN** the search is flagged, and a change to a line outside both is not
