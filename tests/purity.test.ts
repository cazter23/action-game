import { readdirSync, readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import ts from "typescript";
import { expect, test } from "vitest";

const root = resolve("src/sim");
const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((f) =>
  f.endsWith(".ts"),
);
test.each(files)("%s uses only sim imports, seeded randomness and no browser globals", (file) => {
  const path = resolve(root, file);
  const code = readFileSync(path, "utf8");
  const source = ts.createSourceFile(path, code, ts.ScriptTarget.Latest);
  const violations: string[] = [];
  function visit(node: ts.Node) {
    if (ts.isIdentifier(node) && ["window", "document", "navigator", "require"].includes(node.text))
      violations.push(node.text);
    if (
      ts.isPropertyAccessExpression(node) &&
      node.expression.getText(source) === "Math" &&
      node.name.text === "random"
    )
      violations.push("Math.random");
    if (ts.isElementAccessExpression(node) && node.expression.getText(source) === "Math")
      violations.push(node.getText(source));
    if (node.kind === ts.SyntaxKind.ImportKeyword) violations.push("dynamic import");
    ts.forEachChild(node, visit);
  }
  visit(source);
  for (const entry of ts.preProcessFile(code).importedFiles) {
    const target = resolve(path, "..", entry.fileName);
    if (!entry.fileName.startsWith(".") || !target.startsWith(root + sep))
      violations.push(entry.fileName);
  }
  expect(violations).toEqual([]);
});

test("src/sim runtime imports form an acyclic DAG", () => {
  const graph = new Map<string, string[]>();
  const resolveSim = (fromFile: string, specifier: string) => {
    const base = resolve(fromFile, "..", specifier);
    for (const candidate of [`${base}.ts`, resolve(base, "index.ts")]) {
      if (files.some((f) => resolve(root, f) === candidate)) return candidate;
    }
    return null;
  };
  for (const file of files) {
    const path = resolve(root, file);
    const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest);
    const deps: string[] = [];
    for (const stmt of source.statements) {
      if (!ts.isImportDeclaration(stmt) || !ts.isStringLiteral(stmt.moduleSpecifier)) continue;
      const clause = stmt.importClause;
      if (clause?.isTypeOnly) continue;
      const hasRuntimeBinding =
        !clause ||
        !!clause.name ||
        (clause.namedBindings &&
          (ts.isNamespaceImport(clause.namedBindings) ||
            clause.namedBindings.elements.some((el) => !el.isTypeOnly)));
      if (!hasRuntimeBinding) continue;
      const target = resolveSim(path, stmt.moduleSpecifier.text);
      if (target) deps.push(target);
    }
    graph.set(path, deps);
  }
  const state = new Map<string, "visiting" | "done">();
  const cycles: string[] = [];
  function dfs(node: string, stack: string[]) {
    state.set(node, "visiting");
    for (const next of graph.get(node) ?? []) {
      const idx = stack.indexOf(next);
      if (idx !== -1) {
        cycles.push([...stack.slice(idx), next].map((p) => p.slice(root.length + 1)).join(" -> "));
      } else if (!state.has(next)) {
        dfs(next, [...stack, next]);
      }
    }
    state.set(node, "done");
  }
  for (const node of graph.keys()) {
    if (!state.has(node)) dfs(node, [node]);
  }
  expect(cycles).toEqual([]);
});
