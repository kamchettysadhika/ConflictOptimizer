# Merge Conflict Optimizer - VS Code Extension

A VS Code extension that automatically resolves Git merge conflicts using deterministic rules instead of AI, avoiding hallucination issues.

## Features

- **Automatic Conflict Detection**: Scans workspace for merge conflict markers
- **Deterministic Resolution**: Uses rule-based logic instead of AI
- **Preview Mode**: See how conflicts will be resolved before applying changes
- **Configurable Rules**: Customize resolution preferences
- **Status Bar Integration**: Quick access to conflict scanning

## Setup Instructions

### 1. Prerequisites
```bash
# Install Node.js (16+)
# Install VS Code
# Install the VS Code Extension Generator
npm install -g yo generator-code
```

### 2. Create Extension Project
```bash
# Create new folder for your extension
mkdir merge-conflict-optimizer
cd merge-conflict-optimizer

# Initialize extension
yo code

# Choose:
# - New Extension (TypeScript)
# - Name: merge-conflict-optimizer
# - Identifier: merge-conflict-optimizer
# - Description: Automatically resolve Git merge conflicts
```

### 3. Replace Generated Files
Replace the generated files with the ones provided:
- `package.json` - Extension manifest and configuration
- `src/extension.ts` - Main extension logic
- `tsconfig.json` - TypeScript configuration

### 4. Install Dependencies
```bash
npm install simple-git
npm install
```

### 5. Compile and Test
```bash
# Compile TypeScript
npm run compile

# Or watch for changes
npm run watch

# Test the extension
# Press F5 in VS Code to open Extension Development Host
```

## How It Works

### Conflict Detection
- Monitors workspace files for Git conflict markers (`<<<<<<<`, `=======`, `>>>>>>>`)
- Automatically scans when files change (if auto-resolve is enabled)
- Manual scanning via command palette or status bar

### Resolution Rules

1. **Preserve Comments**: Always keep code with comments over code without
2. **Prefer Newer Changes**: Choose content with more recent modifications
3. **Smart Merging**: Merge non-overlapping changes when possible
4. **Fallback**: Default to current branch content

### Commands

- `Merge Optimizer: Resolve All Conflicts` - Auto-resolve all detected conflicts
- `Merge Optimizer: Scan for Conflicts` - Find and list all conflict files
- `Merge Optimizer: Preview Conflict Resolution` - Show resolution preview

### Configuration

```json
{
  "mergeOptimizer.autoResolve": false,        // Auto-resolve when conflicts detected
  "mergeOptimizer.preferNewer": true,         // Prefer newer changes
  "mergeOptimizer.preserveComments": true     // Always preserve comments
}
```

## Development Workflow

### Testing the Extension

1. Open the extension project in VS Code
2. Press `F5` to launch Extension Development Host
3. Open a project with merge conflicts
4. Use Ctrl+Shift+P → "Merge Optimizer" commands

### Creating Test Conflicts

```bash
# Create a test repository
git init test-repo
cd test-repo

# Create conflicting changes on different branches
echo "line 1\noriginal line\nline 3" > test.txt
git add test.txt && git commit -m "initial"

git checkout -b branch1
echo "line 1\nmodified by branch1\nline 3" > test.txt
git add test.txt && git commit -m "branch1 change"

git checkout main
echo "line 1\nmodified by main\nline 3" > test.txt
git add test.txt && git commit -m "main change"

# Create conflict
git merge branch1
# This will create merge conflicts in test.txt
```

### Extending the Logic

The main resolution logic is in the `resolveConflict` method. You can add more sophisticated rules:

```typescript
private resolveConflict(conflict: ConflictMarkers, config: vscode.WorkspaceConfiguration): string {
    // Add your custom resolution rules here
    // Examples:
    // - Prefer changes that add functionality over deletions
    // - Use AST parsing for smarter code merging
    // - Apply language-specific resolution strategies
    // - Consider file history/blame information
    
    return resolvedContent;
}
```

## Publishing

```bash
# Install vsce (VS Code Extension CLI)
npm install -g vsce

# Package extension
vsce package

# Publish to marketplace (requires account setup)
vsce publish
```

## Architecture Notes

- **No AI Dependencies**: Purely rule-based resolution
- **File System Watching**: Real-time conflict detection
- **Git Integration**: Uses simple-git for repository operations
- **Configurable**: User-customizable resolution preferences
- **Preview Mode**: Safe resolution testing before applying changes

This extension provides a solid foundation for deterministic merge conflict resolution that you can extend with more sophisticated rules as needed!