import * as vscode from 'vscode';

export async function explainFSharpSyntax(
  editor: vscode.TextEditor,
  context: vscode.ExtensionContext
) {
  const { document, selection } = editor;

  // Check if text is selected
  if (selection.isEmpty) {
    vscode.window.showWarningMessage('Please select F# code to explain.');
    return;
  }

  const selectedText = document.getText(selection);

  if (!selectedText || selectedText.trim().length === 0) {
    vscode.window.showWarningMessage('Selected text is empty.');
    return;
  }

  try {
    await generateExplanationWithAI(context, selectedText);
  } catch (error) {
    console.error('Syntax explanation failed:', error);
    vscode.window.showErrorMessage(`Syntax explanation failed: ${error}`);
  }
}

async function generateExplanationWithAI(
  context: vscode.ExtensionContext,
  selectedCode: string
) {
  const config = vscode.workspace.getConfiguration('fsharpViz');
  const selectedModel = config.get<string>('aiModel', 'claude-3-5-sonnet-20241022');

  const prompt = createExplanationPrompt(selectedCode);

  return await vscode.window.withProgress({
    location: vscode.ProgressLocation.Notification,
    title: `Explaining F# syntax using ${selectedModel}...`,
    cancellable: true
  }, async (progress, token) => {

    try {
      progress.report({ message: `Connecting to AI model...` });

      // Try to get explanation from AI
      let explanation = await tryLanguageModelAPI(prompt, selectedModel, progress, token);

      if (explanation && !token.isCancellationRequested) {
        progress.report({ message: 'Displaying explanation...' });
        await showExplanationPanel(context, selectedCode, explanation);

        const showNotifications = config.get<boolean>('showNotifications', true);
        if (showNotifications) {
          vscode.window.showInformationMessage(`✅ F# syntax explained using ${selectedModel}!`);
        }
      } else if (!token.isCancellationRequested) {
        vscode.window.showErrorMessage('Failed to generate explanation. Please try again.');
      }
      
    } catch (error) {
      if (!token.isCancellationRequested) {
        console.error('Explanation generation error:', error);
        vscode.window.showErrorMessage(`Failed to generate explanation: ${error}`);
      }
    }
  });
}

async function tryLanguageModelAPI(
  prompt: string,
  model: string,
  progress: vscode.Progress<{message?: string}>, 
  token: vscode.CancellationToken
): Promise<string | null> {
  try {
    // Try using VS Code's built-in Language Model API
    if (typeof vscode.lm !== 'undefined') {
      progress.report({ message: `Connecting to ${model}...` });

      // Get available models
      const availableModels = await vscode.lm.selectChatModels();

      if (availableModels && availableModels.length > 0) {
        // Find the best matching model
        let selectedModel = availableModels[0];

        // Try to find a model that matches our preference
        if (model.includes('claude')) {
          selectedModel = availableModels.find(m => 
            m.name.toLowerCase().includes('claude') || 
            m.name.toLowerCase().includes('anthropic')
          ) || selectedModel;
        } else if (model.includes('gpt-4')) {
          selectedModel = availableModels.find(m => 
            m.name.toLowerCase().includes('gpt-4')
          ) || selectedModel;
        }

        progress.report({ message: `Using model: ${selectedModel.name}` });
        
        const messages = [
          vscode.LanguageModelChatMessage.User(prompt)
        ];
        
        const response = await selectedModel.sendRequest(messages, {
          justification: 'Explain F# syntax for educational purposes'
        }, token);
        
        let fullResponse = '';
        for await (const chunk of response.text) {
          fullResponse += chunk;
          if (token.isCancellationRequested) {
            break;
          }
        }
        
        if (fullResponse && !token.isCancellationRequested) {
          return fullResponse.trim();
        }
      }
    }

    return null;
  } catch (error) {
    console.error('Language Model API failed:', error);
    throw error;
  }
}

function createExplanationPrompt(selectedCode: string): string {
  return `You are an expert F# educator. A developer has selected the following F# code snippet and wants to understand it.

F# Code:
\`\`\`fsharp
${selectedCode}
\`\`\`

Please provide a comprehensive explanation with the following structure:

## 📖 Explanation
[Provide a clear, concise explanation of what this F# syntax does and how it works]

## 🔄 Language Analogy
[If applicable, provide a "one-liner" comparison to equivalent syntax in C# or TypeScript. For example: "This is like C#'s ... " or "Similar to TypeScript's ..."]

## 💡 Why Use This?
[Explain the benefits and use cases for this F# syntax. Why would a developer choose to write code this way? What problems does it solve?]

## ✅ Check Your Understanding
1. [Question 1 - A comprehension question about the syntax]
2. [Question 2 - A question about when to use this pattern]
3. [Question 3 - A question about potential variations or alternatives]

Keep the explanation clear, educational, and beginner-friendly while maintaining technical accuracy. Use markdown formatting.`;
}

async function showExplanationPanel(
  context: vscode.ExtensionContext,
  originalCode: string,
  explanation: string
) {
  const panel = vscode.window.createWebviewPanel(
    'fsharpSyntaxExplanation',
    'F# Syntax Explanation',
    vscode.ViewColumn.Beside,
    {
      enableScripts: true,
      retainContextWhenHidden: true
    }
  );

  // Convert markdown to HTML (simple conversion)
  const explanationHtml = convertMarkdownToHtml(explanation);

  panel.webview.html = getExplanationHtml(originalCode, explanationHtml);
}

function convertMarkdownToHtml(markdown: string): string {
  // Simple markdown to HTML conversion
  let html = markdown;
  
  // Headers
  html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
  html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
  html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');
  
  // Bold
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  
  // Italic
  html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
  
  // Code blocks
  html = html.replace(/```(\w+)?\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>');
  
  // Inline code
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  
  // Links
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  
  // Lists
  html = html.replace(/^\d+\.\s+(.*)$/gim, '<li>$1</li>');
  html = html.replace(/^[\*\-]\s+(.*)$/gim, '<li>$1</li>');
  
  // Wrap consecutive <li> in <ol> or <ul>
  html = html.replace(/(<li>.*<\/li>\n?)+/g, (match) => {
    if (match.includes('1.')) {
      return '<ol>' + match + '</ol>';
    }
    return '<ul>' + match + '</ul>';
  });
  
  // Line breaks
  html = html.replace(/\n\n/g, '</p><p>');
  html = '<p>' + html + '</p>';
  
  return html;
}

function getExplanationHtml(originalCode: string, explanationHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>F# Syntax Explanation</title>
    <style>
        body {
            font-family: var(--vscode-font-family);
            font-size: var(--vscode-font-size);
            color: var(--vscode-foreground);
            background-color: var(--vscode-editor-background);
            padding: 20px;
            line-height: 1.6;
            max-width: 900px;
            margin: 0 auto;
        }
        
        .header {
            border-bottom: 2px solid var(--vscode-panel-border);
            padding-bottom: 15px;
            margin-bottom: 25px;
        }
        
        .header h1 {
            margin: 0;
            color: var(--vscode-textLink-foreground);
            font-size: 24px;
        }
        
        .code-section {
            background-color: var(--vscode-textCodeBlock-background);
            border: 1px solid var(--vscode-panel-border);
            border-radius: 4px;
            padding: 15px;
            margin-bottom: 25px;
            overflow-x: auto;
        }
        
        .code-section h3 {
            margin-top: 0;
            margin-bottom: 10px;
            color: var(--vscode-textLink-foreground);
            font-size: 14px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }
        
        .code-section pre {
            margin: 0;
            font-family: var(--vscode-editor-font-family);
            font-size: var(--vscode-editor-font-size);
            line-height: 1.5;
            white-space: pre-wrap;
            word-wrap: break-word;
        }
        
        .code-section code {
            font-family: var(--vscode-editor-font-family);
        }
        
        .explanation-content {
            margin-top: 20px;
        }
        
        .explanation-content h2 {
            color: var(--vscode-textLink-foreground);
            font-size: 18px;
            margin-top: 25px;
            margin-bottom: 10px;
            border-bottom: 1px solid var(--vscode-panel-border);
            padding-bottom: 5px;
        }
        
        .explanation-content h3 {
            color: var(--vscode-foreground);
            font-size: 16px;
            margin-top: 20px;
            margin-bottom: 8px;
        }
        
        .explanation-content p {
            margin: 10px 0;
        }
        
        .explanation-content code {
            background-color: var(--vscode-textCodeBlock-background);
            padding: 2px 6px;
            border-radius: 3px;
            font-family: var(--vscode-editor-font-family);
            font-size: 0.9em;
        }
        
        .explanation-content pre {
            background-color: var(--vscode-textCodeBlock-background);
            border: 1px solid var(--vscode-panel-border);
            border-radius: 4px;
            padding: 12px;
            overflow-x: auto;
            margin: 10px 0;
        }
        
        .explanation-content pre code {
            background-color: transparent;
            padding: 0;
        }
        
        .explanation-content ul, .explanation-content ol {
            margin: 10px 0;
            padding-left: 30px;
        }
        
        .explanation-content li {
            margin: 8px 0;
        }
        
        .explanation-content blockquote {
            border-left: 4px solid var(--vscode-textLink-foreground);
            padding-left: 15px;
            margin: 15px 0;
            color: var(--vscode-descriptionForeground);
        }
        
        .emoji {
            font-size: 1.2em;
            margin-right: 5px;
        }
        
        .copy-button {
            background-color: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
            border: none;
            padding: 8px 16px;
            border-radius: 4px;
            cursor: pointer;
            margin-top: 10px;
            font-size: 13px;
        }
        
        .copy-button:hover {
            background-color: var(--vscode-button-hoverBackground);
        }
        
        .copy-button:active {
            opacity: 0.8;
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>F# Syntax Explanation</h1>
    </div>
    
    <div class="code-section">
        <h3>📋 Selected Code</h3>
        <pre><code class="language-fsharp">${escapeHtml(originalCode)}</code></pre>
    </div>
    
    <div class="explanation-content">
        ${explanationHtml}
    </div>
    
    <button class="copy-button" onclick="copyExplanation()">📋 Copy Explanation</button>
    
    <script>
        function copyExplanation() {
            const explanationText = document.querySelector('.explanation-content').innerText;
            const codeText = \`F# Code:\\n\${document.querySelector('.code-section pre code').innerText}\\n\\n\`;
            const fullText = codeText + explanationText;
            
            navigator.clipboard.writeText(fullText).then(() => {
                const button = document.querySelector('.copy-button');
                const originalText = button.textContent;
                button.textContent = '✅ Copied!';
                setTimeout(() => {
                    button.textContent = originalText;
                }, 2000);
            });
        }
    </script>
</body>
</html>`;
}

function escapeHtml(text: string): string {
  const map: { [key: string]: string } = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, (m) => map[m]);
}
