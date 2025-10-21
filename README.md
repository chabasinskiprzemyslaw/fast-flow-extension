# fast-flow README

This is the README for your extension "fast-flow". After writing up a brief description, we recommend including the following sections.

## Features

This extension provides AI-powered Mermaid diagram generation for F# functions with configurable AI models:

- **Generate Mermaid Diagrams**: Creates flowchart diagrams from F# function code
- **AI-Powered Generation**: Uses AI models (Claude Sonnet 4, GPT-4, etc.) via GitHub Copilot
- **Multiple AI Models**: Configure which AI model to use for diagram generation
- **Fallback Templates**: Automatic fallback to template diagrams when AI fails
- **Context Menu Integration**: Right-click in F# files to generate diagrams

### AI Model Support

- **Claude 3.5 Sonnet** (Recommended) - Excellent code analysis and structured output
- **GPT-4o** - Multimodal capabilities with strong reasoning
- **GPT-4** - Reliable and well-tested model
- **GPT-3.5 Turbo** - Faster generation for simpler diagrams

## Usage

### Quick Start

1. Open an F# file in VS Code
2. Place your cursor inside a function
3. Right-click and select "F# Viz: Generate Mermaid diagram by AI"
4. **The diagram will appear directly in a new panel** (not in chat)
5. The AI analyzes your function and creates an interactive flowchart

### Features

- **Direct Panel Display**: Diagrams appear in VS Code panels, not chat windows
- **Smart Fallback**: If AI fails, creates enhanced diagrams based on code analysis
- **Interactive Diagrams**: Copy mermaid code or markdown from the panel
- **Multiple Retry Methods**: Uses various AI APIs for reliable generation

### Configure AI Model

1. Open Command Palette (`Ctrl+Shift+P`)
2. Run "F# Viz: Configure AI Model"
3. Select your preferred AI model (Claude Sonnet 4 recommended)

## Requirements

- GitHub Copilot extension must be installed and active
- Access to the configured AI model through Copilot
- F# language support in VS Code

## Extension Settings

This extension contributes the following settings:

- `fsharpViz.aiModel`: Select the AI model to use for diagram generation

  - `claude-3-5-sonnet-20241022` (Default) - Anthropic's Claude 3.5 Sonnet
  - `gpt-4o` - OpenAI's GPT-4o
  - `gpt-4` - OpenAI's GPT-4
  - `gpt-3.5-turbo` - OpenAI's GPT-3.5 Turbo

* `fsharpViz.enableAIFallback`: Enable automatic fallback to template when AI generation fails (Default: `true`)

* `fsharpViz.showNotifications`: Show success notifications when diagrams are generated (Default: `true`)

* `fsharpViz.maxIdentifiers`: Safety cap for how many identifiers to include in call graph (Default: `50`)

## Known Issues

Calling out known issues can help limit users opening duplicate issues against your extension.

## Release Notes

Users appreciate release notes as you update your extension.

### 1.0.0

Initial release of ...

### 1.0.1

Fixed issue #.

### 1.1.0

Added features X, Y, and Z.

---

## Following extension guidelines

Ensure that you've read through the extensions guidelines and follow the best practices for creating your extension.

- [Extension Guidelines](https://code.visualstudio.com/api/references/extension-guidelines)

## Working with Markdown

You can author your README using Visual Studio Code. Here are some useful editor keyboard shortcuts:

- Split the editor (`Cmd+\` on macOS or `Ctrl+\` on Windows and Linux).
- Toggle preview (`Shift+Cmd+V` on macOS or `Shift+Ctrl+V` on Windows and Linux).
- Press `Ctrl+Space` (Windows, Linux, macOS) to see a list of Markdown snippets.

## For more information

- [Visual Studio Code's Markdown Support](http://code.visualstudio.com/docs/languages/markdown)
- [Markdown Syntax Reference](https://help.github.com/articles/markdown-basics/)

**Enjoy!**
