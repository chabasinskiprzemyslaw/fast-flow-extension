import * as path from 'path';
import * as vscode from 'vscode';

export function showMermaidPanel(
  context: vscode.ExtensionContext,
  title: string,
  mermaidContent: string
) {
  const panel = vscode.window.createWebviewPanel(
    'fsharpVizMermaid',
    `Mermaid: ${title}`,
    vscode.ViewColumn.Beside,
    { enableScripts: true }
  );

  const scriptUri = panel.webview.asWebviewUri(
    vscode.Uri.file(path.join(context.extensionPath, 'media', 'mermaid.min.js'))
  );

  const escaped = mermaidContent.replace(/</g, '&lt;').replace(/>/g, '&gt;');

  panel.webview.html = `
<!doctype html>
<html>
<head>
  <meta charset="utf-8"/>
</head>
<body>
  <div style="display:flex; gap:.5rem; margin:.5rem 0;">
    <button id="copyMermaid">Copy Mermaid</button>
    <button id="copyMd">Copy Markdown</button>
  </div>
  <pre class="mermaid" id="m">${escaped}</pre>
  <script src="${scriptUri}"></script>
  <script>
    mermaid.initialize({ startOnLoad: true });

    const vscodeApi = acquireVsCodeApi();
    const mermaidContent = ${JSON.stringify(mermaidContent)};

    document.getElementById('copyMermaid').addEventListener('click', () => {
      vscodeApi.postMessage({ type: 'copy', fmt: 'mermaid', text: mermaidContent });
    });
    document.getElementById('copyMd').addEventListener('click', () => {
      const md = '\`\`\`mermaid\\n' + mermaidContent + '\\n\`\`\`';
      vscodeApi.postMessage({ type: 'copy', fmt: 'md', text: md });
    });
  </script>
</body>
</html>
  `;

  panel.webview.onDidReceiveMessage(msg => {
    if (msg?.type === 'copy' && typeof msg.text === 'string') {
      vscode.env.clipboard.writeText(msg.text);
      vscode.window.showInformationMessage(`Copied ${msg.fmt === 'md' ? 'Markdown' : 'Mermaid'} to clipboard.`);
    }
  });

  return panel;
}
