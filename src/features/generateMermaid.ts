import * as vscode from 'vscode';

import { getEnclosingSymbol } from '../utils/lsp';
import { extractCalleesPoC } from '../utils/textScan';
import { showMermaidPanel } from './mermaidPanel';

function functionDisplayName(sym: vscode.DocumentSymbol): string {
  // Try to build Module.func if parent is a Module
  const parent = sym.detail || ''; // Symbol.detail is often empty for F#, so minimal here
  return sym.name;
}

export async function generateMermaidForCurrentFunction(
  editor: vscode.TextEditor,
  context: vscode.ExtensionContext
) {
  const { document, selection } = editor;
  const pos = selection.active;

  const sym = await getEnclosingSymbol(document, pos);
  if (!sym) {
    vscode.window.showWarningMessage('Could not find an enclosing function symbol.');
    return;
  }

  // Only proceed for functions/methods (F# reports let bindings as Fields)
  const isFn = sym.kind === vscode.SymbolKind.Function ||
               sym.kind === vscode.SymbolKind.Method ||
               sym.kind === vscode.SymbolKind.Field;  // F# functions are reported as Fields
  if (!isFn) {
    vscode.window.showWarningMessage('Place the cursor inside a function to generate its diagram.');
    return;
  }

  const fnText = document.getText(sym.range);
  const name = functionDisplayName(sym);

  // Extract callees (heuristic)
  const cap = vscode.workspace.getConfiguration('fsharpViz').get<number>('maxIdentifiers', 50);
  const callees = extractCalleesPoC(fnText, name, cap);

  const mermaid = buildCallGraphMermaid(name, callees);

  showMermaidPanel(context, name, mermaid);
}

function buildCallGraphMermaid(center: string, callees: string[]): string {
  const safe = (s: string) => s.replace(/"/g, '\\"');
  const lines: string[] = [];
  lines.push('graph LR');
  lines.push(`A["${safe(center)}"]`);
  let i = 0;
  for (const c of callees) {
    const nid = `N${i++}`;
    lines.push(`A --> ${nid}["${safe(c)}"]`);
  }
  return lines.join('\n');
}
