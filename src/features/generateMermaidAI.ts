import * as vscode from 'vscode';

import { getEnclosingSymbol } from '../utils/lsp';
import { showMermaidPanel } from './mermaidPanel';

export async function generateMermaidAIForCurrentFunction(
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

  const isFn = sym.kind === vscode.SymbolKind.Function ||
               sym.kind === vscode.SymbolKind.Method ||
               sym.kind === vscode.SymbolKind.Field ||
               sym.kind === vscode.SymbolKind.Property;
  if (!isFn) {
    vscode.window.showWarningMessage('Place the cursor inside a function to generate its diagram.');
    return;
  }

  const fnText = document.getText(sym.range);
  const name = sym.name;

  try {
    await generateMermaidWithAI(context, name, fnText);
  } catch (error) {
    console.error('AI generation failed:', error);
    vscode.window.showErrorMessage(`AI generation failed: ${error}`);

    // Show fallback template automatically
    const fallbackMermaid = createFallbackMermaid(name);
    showMermaidPanel(context, `${name} (Template)`, fallbackMermaid);
  }
}

async function generateMermaidWithAI(
  context: vscode.ExtensionContext,
  functionName: string,
  functionCode: string
) {
  const config = vscode.workspace.getConfiguration('fsharpViz');
  const selectedModel = config.get<string>('aiModel', 'claude-3-5-sonnet-20241022');
  const enableFallback = config.get<boolean>('enableAIFallback', true);
  
  const prompt = createDetailedMermaidPrompt(functionName, functionCode, selectedModel);
  
  return await vscode.window.withProgress({
    location: vscode.ProgressLocation.Notification,
    title: `Generating AI mermaid for ${functionName} using ${selectedModel}...`,
    cancellable: true
  }, async (progress, token) => {

    try {
      progress.report({ message: `Connecting to Copilot with ${selectedModel}...` });

      // Try multiple approaches to get AI response
      let mermaidCode = await tryDirectCopilotAPI(prompt, selectedModel, progress, token);

      if (!mermaidCode && !token.isCancellationRequested) {
        progress.report({ message: 'Trying Copilot Chat API...' });
        mermaidCode = await tryCopilotChatAPI(prompt, selectedModel, progress, token);
      }

      if (!mermaidCode && !token.isCancellationRequested) {
        progress.report({ message: 'Trying inline completion...' });
        mermaidCode = await tryInlineCompletion(prompt, functionCode, progress, token);
      }

      if (!mermaidCode && !token.isCancellationRequested) {
        progress.report({ message: 'Trying Copilot completion API...' });
        mermaidCode = await tryCopilotCompletionAPI(prompt, functionCode, selectedModel, progress, token);
      }

      if (mermaidCode && !token.isCancellationRequested) {
        progress.report({ message: 'Validating and displaying diagram...' });
        const validatedMermaid = validateAndFixMermaid(mermaidCode);
        showMermaidPanel(context, `${functionName} (AI: ${selectedModel})`, validatedMermaid);

        const config = vscode.workspace.getConfiguration('fsharpViz');
        const showNotifications = config.get<boolean>('showNotifications', true);
        if (showNotifications) {
          vscode.window.showInformationMessage(`✅ AI diagram generated for ${functionName} using ${selectedModel}!`);
        }
      } else if (!token.isCancellationRequested) {
        // If AI failed, try to create an enhanced template based on the function code
        progress.report({ message: 'Creating enhanced diagram from code analysis...' });
        const enhancedMermaid = createEnhancedMermaidFromCode(functionName, functionCode);

        if (enhancedMermaid !== createFallbackMermaid(functionName)) {
          // We created an enhanced version
          showMermaidPanel(context, `${functionName} (Code Analysis)`, enhancedMermaid);
          vscode.window.showInformationMessage(`📊 Enhanced diagram created for ${functionName} through code analysis!`);
        } else if (enableFallback) {
          // Fall back to basic template
          showMermaidPanel(context, `${functionName} (Template)`, enhancedMermaid);
          vscode.window.showWarningMessage('AI generation failed, showing template diagram.');
        } else {
          vscode.window.showErrorMessage('AI generation failed and fallback is disabled.');
        }
      }
      
    } catch (error) {
      if (!token.isCancellationRequested) {
        console.error('AI generation error:', error);
        if (enableFallback) {
          const fallbackMermaid = createFallbackMermaid(functionName);
          showMermaidPanel(context, `${functionName} (Template)`, fallbackMermaid);
          vscode.window.showWarningMessage(`AI failed: ${error}. Showing template.`);
        } else {
          vscode.window.showErrorMessage(`AI generation failed: ${error}`);
        }
      }
    }
  });
}

async function tryDirectCopilotAPI(
  prompt: string,
  model: string,
  progress: vscode.Progress<{message?: string}>, 
  token: vscode.CancellationToken
): Promise<string | null> {
  try {
    // Try using VS Code's built-in Language Model API first
    if (typeof vscode.lm !== 'undefined') {
      progress.report({ message: `Connecting to ${model}...` });

      // Try to get models that match our preference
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
          justification: 'Generate Mermaid diagram for F# function analysis'
        }, token);
        
        let fullResponse = '';
        for await (const chunk of response.text) {
          fullResponse += chunk;
          if (token.isCancellationRequested) {
            break;
          }
        }
        
        if (fullResponse && !token.isCancellationRequested) {
          return extractAndValidateMermaid(fullResponse);
        }
      }
    }

    return null;
  } catch (error) {
    console.log('Language Model API failed:', error);
    return null;
  }
}

async function tryInlineCompletion(
  prompt: string, 
  functionCode: string,
  progress: vscode.Progress<{message?: string}>, 
  token: vscode.CancellationToken
): Promise<string | null> {
  try {
    progress.report({ message: 'Trying Copilot inline completion...' });
    
    // Create a temporary document that's more likely to trigger Copilot
    const tempContent = `${prompt}

F# Function Code:
\`\`\`fsharp
${functionCode}
\`\`\`

Mermaid Diagram:
\`\`\`mermaid
`;

    const tempDoc = await vscode.workspace.openTextDocument({
      content: tempContent,
      language: 'markdown'
    });

    // Show the document to make it active (required for some completions)
    const editor = await vscode.window.showTextDocument(tempDoc, { 
      viewColumn: vscode.ViewColumn.Active,
      preserveFocus: true,
      preview: true 
    });

    // Position cursor after "```mermaid\n"
    const position = new vscode.Position(tempDoc.lineCount - 1, 0);
    editor.selection = new vscode.Selection(position, position);

    // Wait a moment for Copilot to process
    await new Promise(resolve => setTimeout(resolve, 500));

    // Try to get inline completions
    const completions = await vscode.commands.executeCommand<vscode.InlineCompletionList>(
      'vscode.executeInlineCompletionProvider',
      tempDoc.uri,
      position,
      {
        triggerKind: vscode.InlineCompletionTriggerKind.Automatic,
        selectedCompletionInfo: undefined
      }
    );

    // Close the temporary document
    await vscode.commands.executeCommand('workbench.action.closeActiveEditor');

    if (completions && completions.items.length > 0) {
      const completion = completions.items[0].insertText;
      const text = typeof completion === 'string' ? completion : completion.value;
      
      if (text && (text.includes('graph TD') || text.includes('flowchart TD') || text.includes('-->'))) {
        return extractAndValidateMermaid(text);
      }
    }

    return null;
  } catch (error) {
    console.log('Inline completion failed:', error);
    return null;
  }
}

async function tryCopilotChatAPI(
  prompt: string,
  model: string,
  progress: vscode.Progress<{message?: string}>, 
  token: vscode.CancellationToken
): Promise<string | null> {
  try {
    // Use VS Code's language model API if available
    if (typeof vscode.lm !== 'undefined') {
      progress.report({ message: `Requesting ${model} via Language Model API...` });

      const models = await vscode.lm.selectChatModels({
        family: model.includes('claude') ? 'claude' : 'gpt'
      });

      if (models && models.length > 0) {
        const chatModel = models[0];
        const messages = [
          vscode.LanguageModelChatMessage.User(prompt)
        ];

        const response = await chatModel.sendRequest(messages, {}, token);
        let fullResponse = '';

        for await (const chunk of response.text) {
          fullResponse += chunk;
          if (token.isCancellationRequested) {
            break;
          }
        }

        if (fullResponse && !token.isCancellationRequested) {
          return extractAndValidateMermaid(fullResponse);
        }
      }
    }

    return null;
  } catch (error) {
    console.log('Language Model API failed:', error);
    return null;
  }
}

async function tryCopilotCompletionAPI(
  prompt: string,
  functionCode: string,
  model: string,
  progress: vscode.Progress<{message?: string}>, 
  token: vscode.CancellationToken
): Promise<string | null> {
  try {
    // Try using the completion API with a structured format that Copilot can complete
    const completionPrompt = `Generate a Mermaid flowchart diagram for the following F# function.

Function Code:
${functionCode}

Requirements: Use flowchart TD format, show control flow and conditions.

Mermaid Diagram:
flowchart TD`;

    // Create temporary document for completion
    const tempDoc = await vscode.workspace.openTextDocument({
      content: completionPrompt,
      language: 'markdown'
    });

    // Try Copilot completions
    const completions = await vscode.commands.executeCommand<vscode.CompletionList>(
      'vscode.executeCompletionItemProvider',
      tempDoc.uri,
      new vscode.Position(tempDoc.lineCount - 1, completionPrompt.split('\n').pop()!.length)
    );

    if (completions && completions.items.length > 0) {
      // Look for a completion that contains mermaid syntax
      for (const item of completions.items) {
        const text = typeof item.insertText === 'string' ? item.insertText : item.insertText?.value;
        if (text && (text.includes('-->') || text.includes('flowchart') || text.includes('graph'))) {
          const fullMermaid = `flowchart TD${text}`;
          return validateAndFixMermaid(fullMermaid);
        }
      }
    }

    return null;
  } catch (error) {
    console.log('Copilot completion API failed:', error);
    return null;
  }
}

async function tryChatAPI(
  prompt: string,
  progress: vscode.Progress<{message?: string}>, 
  token: vscode.CancellationToken
): Promise<string | null> {
  try {
    // Try to use the newer Chat API if available
    if (typeof vscode.chat !== 'undefined') {
      // Create a simple chat request
      const participants = await vscode.commands.executeCommand<any[]>('workbench.action.chat.getParticipants');
      
      if (participants && participants.length > 0) {
        const copilotParticipant = participants.find((p: any) => 
          p.id === 'copilot' || p.name?.toLowerCase().includes('copilot')
        );

        if (copilotParticipant) {
          // This is a simplified approach - actual implementation may vary
          const response = await vscode.commands.executeCommand(
            'workbench.action.chat.submitPrompt',
            prompt
          );

          if (response && typeof response === 'string') {
            return response;
          }
        }
      }
    }

    return null;
  } catch (error) {
    console.log('Chat API failed:', error);
    return null;
  }
}

function createDetailedMermaidPrompt(functionName: string, functionCode: string, model: string = 'claude-3-5-sonnet-20241022'): string {
  const modelSpecificInstructions = model.includes('claude') ? 
    'As Claude, analyze this code systematically and create a precise flowchart.' :
    'Analyze this code and create a flowchart.';

  return `${modelSpecificInstructions}

Create a mermaid flowchart for this F# function. Respond with ONLY the mermaid code, properly formatted with line breaks.

Function: ${functionName}
\`\`\`fsharp
${functionCode}
\`\`\`

Requirements:
- Use "graph TD" or "flowchart TD" as the diagram type
- Each node/arrow on separate line  
- Use A[text] --> B[text] syntax
- Show control flow, conditions, function calls
- Include error handling paths if present
- Make node labels descriptive but concise

Example format:
\`\`\`
graph TD
    A[Start] --> B[Process Input]
    B --> C{Condition?}
    C -->|Yes| D[Action 1]
    C -->|No| E[Action 2]
\`\`\``;
}

function extractAndValidateMermaid(aiResponse: string): string | null {
  console.log('AI Response:', aiResponse);
  
  // Try to extract mermaid code from markdown blocks
  const mermaidBlockMatch = aiResponse.match(/```(?:mermaid)?\s*((?:graph|flowchart)[\s\S]*?)```/i);
  if (mermaidBlockMatch) {
    let mermaidCode = mermaidBlockMatch[1].trim();
    return validateAndFixMermaid(mermaidCode);
  }
  
  // Try to find mermaid code without markdown blocks
  const directMatch = aiResponse.match(/((?:graph|flowchart)\s+TD[\s\S]*)/i);
  if (directMatch) {
    let mermaidCode = directMatch[1].trim();
    return validateAndFixMermaid(mermaidCode);
  }
  
  // If no proper mermaid found, try to fix the format
  if (aiResponse.includes('graph TD') || aiResponse.includes('flowchart TD')) {
    return validateAndFixMermaid(aiResponse);
  }
  
  return null;
}

function validateAndFixMermaid(mermaidCode: string): string {
  console.log('Original mermaid code:', mermaidCode);
  
  // Clean up the code
  let cleaned = mermaidCode
    .replace(/```mermaid/gi, '') // Remove markdown blocks
    .replace(/```/g, '')
    .trim();
  
  // If it's all on one line, try to fix it
  if (!cleaned.includes('\n') && cleaned.includes('-->')) {
    console.log('Fixing single-line mermaid code...');
    
    // Split on common patterns and add line breaks
    cleaned = cleaned
      .replace(/-->/g, '\n    -->')
      .replace(/graph TD/gi, 'graph TD\n')
      .replace(/flowchart TD/gi, 'flowchart TD\n')
      .replace(/style /g, '\n    style ')
      .replace(/\s+/g, ' ')  // Normalize whitespace
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0)
      .join('\n');
  }

  // Ensure it starts with proper graph declaration
  if (!cleaned.match(/^(graph|flowchart)\s+TD/i)) {
    cleaned = 'graph TD\n' + cleaned;
  }

  // Basic validation
  const isValid = cleaned.includes('-->') || cleaned.includes('---') || 
                  cleaned.match(/[A-Z]\d*\[.*?\]/); // Has nodes

  if (!isValid) {
    throw new Error('Generated code does not appear to be valid mermaid syntax');
  }

  console.log('Fixed mermaid code:', cleaned);
  return cleaned;
}



function createEnhancedMermaidFromCode(functionName: string, functionCode: string): string {
  // Analyze F# code patterns to create a more accurate diagram
  const lines = functionCode.split('\n').map(line => line.trim()).filter(line => line.length > 0);

  let hasConditions = false;
  let hasRecursion = false;
  let hasPatternMatch = false;
  let hasLetBindings = false;
  let conditions: string[] = [];
  
  // Analyze the code
  for (const line of lines) {
    if (line.includes('if ') && line.includes('then')) {
      hasConditions = true;
      // Extract condition
      const conditionMatch = line.match(/if\s+(.+?)\s+then/);
      if (conditionMatch) {
        conditions.push(conditionMatch[1]);
      }
    }
    
    if (line.includes(functionName) && line.includes('(')) {
      hasRecursion = true;
    }
    
    if (line.includes('match ') || line.includes('|')) {
      hasPatternMatch = true;
    }
    
    if (line.includes('let ')) {
      hasLetBindings = true;
    }
  }
  
  // Build diagram based on analysis
  if (hasConditions || hasPatternMatch) {
    return createConditionalMermaid(functionName, conditions, hasRecursion);
  } else if (hasRecursion) {
    return createRecursiveMermaid(functionName);
  } else if (hasLetBindings) {
    return createSequentialMermaid(functionName);
  }
  
  // Fallback to basic template
  return createFallbackMermaid(functionName);
}

function createConditionalMermaid(functionName: string, conditions: string[], hasRecursion: boolean): string {
  const condition = conditions.length > 0 ? conditions[0] : 'condition';
  const recursionPart = hasRecursion ? `
    D --> E[Recursive Call: ${functionName}]
    E --> F[Combine Results]
    F --> G[Return Result]` : `
    D --> G[Return Result]`;

  return `flowchart TD
    A[Start: ${functionName}] --> B[Check: ${condition}]
    B -->|True| C[Base Case]
    B -->|False| D[Process]${recursionPart}
    C --> H[Return Base Value]
    
    style A fill:#e1f5fe
    style G fill:#e8f5e8
    style H fill:#e8f5e8`;
}

function createRecursiveMermaid(functionName: string): string {
  return `flowchart TD
    A[Start: ${functionName}] --> B{Base Case?}
    B -->|Yes| C[Return Base Value]
    B -->|No| D[Process Current]
    D --> E[Recursive Call: ${functionName}]
    E --> F[Combine with Result]
    F --> G[Return Combined Result]
    
    style A fill:#e1f5fe
    style C fill:#e8f5e8
    style G fill:#e8f5e8`;
}

function createSequentialMermaid(functionName: string): string {
  return `flowchart TD
    A[Start: ${functionName}] --> B[Initialize Variables]
    B --> C[Process Input]
    C --> D[Transform Data]
    D --> E[Compute Result]
    E --> F[Return Result]
    
    style A fill:#e1f5fe
    style F fill:#e8f5e8`;
}

function createFallbackMermaid(functionName: string): string {
  return `graph TD
    A[Start: ${functionName}] --> B[Initialize]
    B --> C{Check Input}
    C -->|Valid| D[Process Data]
    C -->|Invalid| E[Handle Error]
    D --> F[Transform Result]
    F --> G[Return Success]
    E --> H[Return Error]
    
    style A fill:#e1f5fe
    style G fill:#e8f5e8
    style H fill:#ffebee`;
}

/**
 * Get model-specific configuration for better prompt handling
 */
function getModelConfiguration(model: string) {
  if (model.includes('claude')) {
    return {
      systemPrompt: "You are Claude, an AI assistant created by Anthropic. You excel at code analysis and flowchart generation.",
      temperature: 0.1,
      maxTokens: 1000
    };
  } else if (model.includes('gpt-4')) {
    return {
      systemPrompt: "You are a precise code analysis assistant specializing in flowchart generation.",
      temperature: 0.2,
      maxTokens: 800
    };
  } else {
    return {
      systemPrompt: "You are an AI assistant that creates flowcharts from code.",
      temperature: 0.3,
      maxTokens: 600
    };
  }
}