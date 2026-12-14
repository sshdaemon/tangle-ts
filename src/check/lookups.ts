import ts from 'typescript';
import { isFunctionLike } from './functions.ts';

/** Array methods whose callback runs once per element. */
const LOOP_METHODS: ReadonlySet<string> = new Set(['map', 'flatMap', 'forEach', 'filter', 'reduce', 'reduceRight', 'some', 'every', 'find', 'findIndex', 'findLast', 'findLastIndex']);

/** Array methods that search the list with a predicate. */
const SEARCH_METHODS: ReadonlySet<string> = new Set(['find', 'findIndex', 'findLast', 'findLastIndex', 'filter', 'some', 'every']);

/** A search of an outer list, keyed on the current element of a loop around it. */
export interface LoopLookup {
  /** The searching call, such as `payments.find(...)`. */
  readonly call: ts.CallExpression;
  /** `payments.find`. */
  readonly search: string;
  /** What the loop goes over, such as `sessions`. */
  readonly loop: string;
  /** The loop's head: a change there makes the shape too. */
  readonly head: ts.Node;
}

interface Loop {
  readonly body: ts.Node;
  readonly label: string;
  readonly head: ts.Node;
  /** Names bound per element: callback parameters, the for-of variable and declarations in the body, of this loop and the loops around it. */
  readonly names: ReadonlySet<string>;
}

/**
 * `outer.find(x => x.id === item.id)` inside a loop over items: the list is searched again for every
 * element. Reported when the searched list is not bound by the loop and the predicate compares its own
 * element with a value of the loop's element, so building a Map or a grouping once would do instead.
 */
export function loopLookups(sf: ts.SourceFile): LoopLookup[] {
  const out: LoopLookup[] = [];
  const visit = (node: ts.Node, loop: Loop | undefined) => {
    if (loop && ts.isCallExpression(node)) {
      const hit = lookupIn(node, loop, sf);
      if (hit) out.push(hit);
    }
    const inner = loopOf(node, sf);
    // Names of every enclosing loop count, so a search keyed on an outer loop's element is found too.
    const within = inner && { ...inner, names: new Set([...(loop?.names ?? []), ...inner.names]) };
    ts.forEachChild(node, (child) => visit(child, within?.body === child ? within : loop));
  };
  visit(sf, undefined);
  return out;
}

/** A for-of statement, or an array method call with a callback, as a loop. */
function loopOf(node: ts.Node, sf: ts.SourceFile): Loop | undefined {
  if (ts.isForOfStatement(node)) {
    const names = new Set<string>();
    if (ts.isVariableDeclarationList(node.initializer)) for (const d of node.initializer.declarations) addBound(d.name, names);
    addDeclared(node.statement, names);
    return { body: node.statement, label: short(node.expression.getText(sf)), head: node.initializer, names };
  }
  if (!ts.isArrowFunction(node) && !ts.isFunctionExpression(node)) return undefined;
  const call = node.parent;
  if (!ts.isCallExpression(call) || call.arguments[0] !== node || !ts.isPropertyAccessExpression(call.expression)) return undefined;
  if (!LOOP_METHODS.has(call.expression.name.text)) return undefined;
  const names = new Set<string>();
  for (const p of node.parameters) addBound(p.name, names);
  addDeclared(node.body, names);
  return { body: node.body, label: short(call.expression.expression.getText(sf)), head: call.expression.name, names };
}

function lookupIn(call: ts.CallExpression, loop: Loop, sf: ts.SourceFile): LoopLookup | undefined {
  const callee = call.expression;
  if (!ts.isPropertyAccessExpression(callee) || !SEARCH_METHODS.has(callee.name.text)) return undefined;
  const list = rootName(callee.expression);
  if (list === undefined || loop.names.has(list)) return undefined;
  const predicate = call.arguments[0];
  if (!predicate || !(ts.isArrowFunction(predicate) || ts.isFunctionExpression(predicate))) return undefined;
  if (!comparesWithLoop(predicate, loop.names)) return undefined;
  return { call, search: short(callee.getText(sf)), loop: loop.label, head: loop.head };
}

/** `this.items` and `store.items` name `this` and `store`; a call or element access names nothing. */
function rootName(e: ts.Expression): string | undefined {
  if (ts.isIdentifier(e)) return e.text;
  if (e.kind === ts.SyntaxKind.ThisKeyword) return 'this';
  if (ts.isPropertyAccessExpression(e)) return rootName(e.expression);
  return undefined;
}

/** The predicate holds `===` or `==` with its own element on one side and only the loop's element on the other. */
function comparesWithLoop(predicate: ts.ArrowFunction | ts.FunctionExpression, loopNames: ReadonlySet<string>): boolean {
  const own = new Set<string>();
  for (const p of predicate.parameters) addBound(p.name, own);
  let found = false;
  const visit = (node: ts.Node) => {
    if (found || (node !== predicate && isFunctionLike(node))) return;
    if (ts.isBinaryExpression(node) && isEquality(node.operatorToken.kind)) {
      const l = namesIn(node.left);
      const r = namesIn(node.right);
      found = keyed(l, r, own, loopNames) || keyed(r, l, own, loopNames);
    }
    ts.forEachChild(node, visit);
  };
  visit(predicate.body);
  return found;
}

function keyed(element: ReadonlySet<string>, key: ReadonlySet<string>, own: ReadonlySet<string>, loopNames: ReadonlySet<string>): boolean {
  return [...element].some((n) => own.has(n)) && key.size > 0 && [...key].every((n) => loopNames.has(n) && !own.has(n));
}

function isEquality(k: ts.SyntaxKind): boolean {
  return k === ts.SyntaxKind.EqualsEqualsEqualsToken || k === ts.SyntaxKind.EqualsEqualsToken;
}

/** Identifiers read in an expression, without property names. */
function namesIn(e: ts.Expression): Set<string> {
  const out = new Set<string>();
  const visit = (node: ts.Node) => {
    if (ts.isIdentifier(node) && !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)) out.add(node.text);
    ts.forEachChild(node, visit);
  };
  visit(e);
  return out;
}

function addBound(binding: ts.BindingName, into: Set<string>): void {
  if (ts.isIdentifier(binding)) into.add(binding.text);
  else for (const el of binding.elements) if (!ts.isOmittedExpression(el)) addBound(el.name, into);
}

/** Variables declared in a loop body, not in functions nested in it. */
function addDeclared(body: ts.Node, into: Set<string>): void {
  const visit = (node: ts.Node) => {
    if (node !== body && isFunctionLike(node)) return;
    if (ts.isVariableDeclaration(node)) addBound(node.name, into);
    ts.forEachChild(node, visit);
  };
  visit(body);
}

/** Code text for a message: whitespace collapsed, long chains cut. */
function short(text: string): string {
  const flat = text.replaceAll(/\s+/g, ' ');
  return flat.length <= 40 ? flat : `${flat.slice(0, 37)}...`;
}
