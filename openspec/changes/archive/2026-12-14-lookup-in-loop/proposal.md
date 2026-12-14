# Proposal

## Why

A search of a whole list inside a loop over another list, such as `refunds.find((r) => r.orderId === order.id)` inside `orders.map(...)`, does work proportional to both lists. It reads simply, so no size or bug rule flags it, and review misses it. Building a Map or a grouping once before the loop does the same in one pass. Neither oxlint nor sonarjs has a rule for it, so tangle finds it from the syntax.

## What Changes

- A new rule, `tangle/lookup-in-loop`, run by tangle like the other shape rules.
- Its hits are reported as `low` findings in a new `performance` category, wherever they land on a changed line or the loop's head changed.
- Spec files get no lookup findings by default, as with the other shape rules.
- The change list format does not change.

## Capabilities

### Modified Capabilities

- `shape-findings`: the lookup-in-loop rule.
- `report`: findings can have the category `performance`.

## Impact

`report.json` readers see a fourth category value and a new rule name. Existing findings and their ids do not change.
