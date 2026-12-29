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
