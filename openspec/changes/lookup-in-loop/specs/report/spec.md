## MODIFIED Requirements

### Requirement: Finding fields

Each finding SHALL carry an id, severity (`low` or `medium`), category (`complexity`, `correctness`, `design` or `performance`), `where` (`path:line:column` of the first hit), a plain-language claim, evidence, rule and function, plus score or count for size findings.

#### Scenario: Size finding evidence

- **WHEN** a function crosses the cognitive complexity limit of 15
- **THEN** its evidence names the limit as "15 allowed"

#### Scenario: Shape finding category

- **WHEN** a changed public method takes a boolean it only branches on
- **THEN** its finding has category `design` and severity `low`

#### Scenario: Lookup finding category

- **WHEN** a changed line searches an outer list keyed on a loop's element
- **THEN** its finding has category `performance` and severity `low`
