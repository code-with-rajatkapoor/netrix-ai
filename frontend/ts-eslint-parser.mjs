import ts from 'typescript';
import * as espree from 'espree';

// Minimal ESLint parser for TypeScript/TSX using the project's TypeScript compiler.
function parse(code, options = {}) {
  const fileName = options.filePath || 'file.tsx';
  if (fileName.endsWith('.d.ts')) {
    return espree.parse('', {
      ecmaVersion: 'latest',
      sourceType: 'module',
      loc: true,
      range: true,
      comment: true,
      tokens: true,
    });
  }
  const transpiled = ts.transpileModule(code, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.Preserve,
      isolatedModules: true,
    },
    fileName,
  });

  return espree.parse(transpiled.outputText, {
    ecmaVersion: 'latest',
    sourceType: 'module',
    ecmaFeatures: { jsx: fileName.endsWith('.tsx') || fileName.endsWith('.jsx') },
    loc: true,
    range: true,
    comment: true,
    tokens: true,
  });
}

export function parseForESLint(code, options = {}) {
  const ast = parse(code, options);
  return {
    ast,
    visitorKeys: espree.VisitorKeys,
    services: {},
  };
}

export default { parse, parseForESLint };
