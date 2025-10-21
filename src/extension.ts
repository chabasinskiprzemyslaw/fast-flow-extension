import * as vscode from 'vscode';

import { explainFSharpSyntax } from './features/explainSyntax';
import { generateMermaidForCurrentFunction } from './features/generateMermaid';
import { generateMermaidAIForCurrentFunction } from './features/generateMermaidAI';

export function activate(context: vscode.ExtensionContext) {
  // Register the original mermaid generation command
  const cmd = vscode.commands.registerCommand(
    'fsharpViz.generateMermaid',
    async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.document.languageId !== 'fsharp') {
        vscode.window.showInformationMessage('Open an F# file to generate a Mermaid diagram.');
        return;
      }
      try {
        await generateMermaidForCurrentFunction(editor, context);
      } catch (err: any) {
        console.error(err);
        vscode.window.showErrorMessage(`F# Viz: ${err?.message ?? 'Unexpected error'}`);
      }
    }
  );

  // Register the AI-powered mermaid generation command
  const aiCmd = vscode.commands.registerCommand(
    'fsharpViz.generateMermaidAI',
    async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.document.languageId !== 'fsharp') {
        vscode.window.showInformationMessage('Open an F# file to generate an AI-powered Mermaid diagram.');
        return;
      }
      try {
        await generateMermaidAIForCurrentFunction(editor, context);
      } catch (err: any) {
        console.error(err);
        vscode.window.showErrorMessage(`F# Viz AI: ${err?.message ?? 'Unexpected error'}`);
      }
    }
  );

  // Register the AI model configuration command
  const configCmd = vscode.commands.registerCommand(
    'fsharpViz.configureAIModel',
    async () => {
      const config = vscode.workspace.getConfiguration('fsharpViz');
      const currentModel = config.get<string>('aiModel', 'claude-3-5-sonnet-20241022');
      
      const models = [
        { label: 'Claude 3.5 Sonnet (Recommended)', value: 'claude-3-5-sonnet-20241022', description: 'Anthropic\'s latest model with excellent code analysis' },
        { label: 'GPT-4o', value: 'gpt-4o', description: 'OpenAI\'s multimodal model' },
        { label: 'GPT-4', value: 'gpt-4', description: 'OpenAI\'s flagship model' },
        { label: 'GPT-3.5 Turbo', value: 'gpt-3.5-turbo', description: 'Faster and more cost-effective' }
      ];

      const selectedItem = await vscode.window.showQuickPick(
        models.map(m => ({
          label: m.label + (m.value === currentModel ? ' (Current)' : ''),
          description: m.description,
          value: m.value
        })),
        {
          title: 'Select AI Model for Mermaid Generation',
          placeHolder: 'Choose the AI model to use for generating diagrams'
        }
      );

      if (selectedItem && selectedItem.value !== currentModel) {
        await config.update('aiModel', selectedItem.value, vscode.ConfigurationTarget.Global);
        vscode.window.showInformationMessage(`AI model updated to: ${selectedItem.label.replace(' (Current)', '')}`);
      }
    }
  );

  // Register the F# syntax explanation command
  const explainCmd = vscode.commands.registerCommand(
    'fsharpViz.explainSyntax',
    async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.document.languageId !== 'fsharp') {
        vscode.window.showInformationMessage('Open an F# file to explain syntax.');
        return;
      }
      try {
        await explainFSharpSyntax(editor, context);
      } catch (err: any) {
        console.error(err);
        vscode.window.showErrorMessage(`F# Viz: ${err?.message ?? 'Unexpected error'}`);
      }
    }
  );

  context.subscriptions.push(cmd, aiCmd, configCmd, explainCmd);
}

// This method is called when your extension is deactivated
export function deactivate() {}
