import * as vscode from 'vscode';

export async function getEnclosingSymbol(
  doc: vscode.TextDocument,
  position: vscode.Position
): Promise<vscode.DocumentSymbol | undefined> {
  // Try document symbols first (hierarchical)
  let symbols = await vscode.commands.executeCommand<vscode.DocumentSymbol[]>(
    'vscode.executeDocumentSymbolProvider',
    doc.uri
  );

  if (symbols && symbols.length > 0 && !('children' in symbols[0])) {
    console.log('Received SymbolInformation instead of DocumentSymbol, converting...');

    const symbolInfos = symbols as unknown as vscode.SymbolInformation[];
    const candidates = symbolInfos.filter(s => s.location.range.contains(position));
    if (candidates.length === 0) {
      return undefined;
    }

    // Find the most specific symbol (smallest range)
    const bestCandidate = candidates.reduce((best, current) => {
      const bestSize = (best.location.range.end.line - best.location.range.start.line) * 1000 +
                      (best.location.range.end.character - best.location.range.start.character);
      const currentSize = (current.location.range.end.line - current.location.range.start.line) * 1000 +
                         (current.location.range.end.character - current.location.range.start.character);

      const isFunctionLike = (kind: vscode.SymbolKind) =>
        kind === vscode.SymbolKind.Function ||
        kind === vscode.SymbolKind.Method ||
        kind === vscode.SymbolKind.Property;

      if (isFunctionLike(current.kind) && best.kind === vscode.SymbolKind.Module) {
        return current;
      }
      if (isFunctionLike(best.kind) && current.kind === vscode.SymbolKind.Module) {
        return best;
      }

      return currentSize < bestSize ? current : best;
    });

    // Convert SymbolInformation to DocumentSymbol-like structure
    return {
      name: bestCandidate.name,
      detail: '',
      kind: bestCandidate.kind,
      range: bestCandidate.location.range,
      selectionRange: bestCandidate.location.range,
      children: []
    };
  }

  // Handle proper DocumentSymbol array
  if (!symbols || symbols.length === 0) {
    return undefined;
  }

  const all: vscode.DocumentSymbol[] = [];
  const collect = (s: vscode.DocumentSymbol) => {
    all.push(s);
    if (s.children) {
      s.children.forEach(collect);
    }
  };
  symbols.forEach(collect);

  const candidates = all.filter(s => s.range.contains(position));

  if (candidates.length === 0) {
    return undefined;
  }

  // Improved scoring for F# symbols
  const byKindScore = (k: vscode.SymbolKind) => {
    switch (k) {
      case vscode.SymbolKind.Function:    // F# functions (rare)
      case vscode.SymbolKind.Method:      // F# member methods
      case vscode.SymbolKind.Property:    // F# let bindings (most F# functions)
        return 3;
      case vscode.SymbolKind.Field:       // F# fields
        return 2;
      case vscode.SymbolKind.Module:      // F# modules
      case vscode.SymbolKind.Namespace:   // F# namespaces
        return 1;
      default:
        return 1;
    }
  };

  return candidates.sort((a, b) => {
    const aScore = byKindScore(a.kind);
    const bScore = byKindScore(b.kind);
    if (aScore !== bScore) {
      return bScore - aScore;
    }

    // Prefer smaller ranges (more specific symbols)
    const aSize = (a.range.end.line - a.range.start.line) * 1000 +
                  (a.range.end.character - a.range.start.character);
    const bSize = (b.range.end.line - b.range.start.line) * 1000 +
                  (b.range.end.character - b.range.start.character);
    return aSize - bSize;
  })[0];
}
