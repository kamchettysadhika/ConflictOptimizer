import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { simpleGit, SimpleGit } from 'simple-git';

interface ConflictMarkers {
    start: number;
    separator: number;
    end: number;
    currentContent: string;
    incomingContent: string;
}

export function activate(context: vscode.ExtensionContext) {
    const conflictOptimizer = new MergeConflictOptimizer();
    
    // Register commands
    const resolveCommand = vscode.commands.registerCommand('mergeOptimizer.resolveConflicts', () => {
        conflictOptimizer.resolveAllConflicts();
    });
    
    const scanCommand = vscode.commands.registerCommand('mergeOptimizer.scanForConflicts', () => {
        conflictOptimizer.scanForConflicts();
    });
    
    const previewCommand = vscode.commands.registerCommand('mergeOptimizer.previewResolution', () => {
        conflictOptimizer.previewCurrentFileResolution();
    });
    
    // Watch for file changes to detect conflicts
    const fileWatcher = vscode.workspace.createFileSystemWatcher('**/*');
    fileWatcher.onDidChange((uri) => {
        if (vscode.workspace.getConfiguration('mergeOptimizer').get('autoResolve')) {
            conflictOptimizer.checkFileForConflicts(uri);
        }
    });
    
    context.subscriptions.push(resolveCommand, scanCommand, previewCommand, fileWatcher);
    
    // Status bar item
    const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    statusBarItem.command = 'mergeOptimizer.scanForConflicts';
    statusBarItem.text = "$(git-merge) Check Conflicts";
    statusBarItem.show();
    context.subscriptions.push(statusBarItem);
}

class MergeConflictOptimizer {
    private git: SimpleGit;
    private outputChannel: vscode.OutputChannel;
    
    constructor() {
        this.git = simpleGit();
        this.outputChannel = vscode.window.createOutputChannel('Merge Conflict Optimizer');
    }
    
    async resolveAllConflicts(): Promise<void> {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
        if (!workspaceFolder) {
            vscode.window.showErrorMessage('No workspace folder found');
            return;
        }
        
        try {
            const conflictFiles = await this.findConflictFiles(workspaceFolder.uri.fsPath);
            
            if (conflictFiles.length === 0) {
                vscode.window.showInformationMessage('No merge conflicts found!');
                return;
            }
            
            let resolvedCount = 0;
            
            for (const file of conflictFiles) {
                const resolved = await this.resolveFileConflicts(file);
                if (resolved) {
                    resolvedCount++;
                }
            }
            
            vscode.window.showInformationMessage(
                `Resolved conflicts in ${resolvedCount}/${conflictFiles.length} files`
            );
            
        } catch (error) {
            vscode.window.showErrorMessage(`Error resolving conflicts: ${error}`);
        }
    }
    
    async scanForConflicts(): Promise<void> {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
        if (!workspaceFolder) {
            vscode.window.showErrorMessage('No workspace folder found');
            return;
        }
        
        const conflictFiles = await this.findConflictFiles(workspaceFolder.uri.fsPath);
        
        if (conflictFiles.length === 0) {
            vscode.window.showInformationMessage('No merge conflicts found!');
            return;
        }
        
        const fileNames = conflictFiles.map(f => path.basename(f)).join(', ');
        const action = await vscode.window.showInformationMessage(
            `Found conflicts in ${conflictFiles.length} files: ${fileNames}`,
            'Resolve All',
            'Open First'
        );
        
        if (action === 'Resolve All') {
            this.resolveAllConflicts();
        } else if (action === 'Open First') {
            const doc = await vscode.workspace.openTextDocument(conflictFiles[0]);
            vscode.window.showTextDocument(doc);
        }
    }
    
    async previewCurrentFileResolution(): Promise<void> {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            vscode.window.showErrorMessage('No active editor');
            return;
        }
        
        const content = editor.document.getText();
        const conflicts = this.parseConflicts(content);
        
        if (conflicts.length === 0) {
            vscode.window.showInformationMessage('No conflicts found in current file');
            return;
        }
        
        const resolved = this.optimizeConflicts(content, conflicts);
        
        // Show diff in new document
        const doc = await vscode.workspace.openTextDocument({
            content: resolved,
            language: editor.document.languageId
        });
        await vscode.window.showTextDocument(doc, vscode.ViewColumn.Beside);
    }
    
    async checkFileForConflicts(uri: vscode.Uri): Promise<void> {
        try {
            const content = await vscode.workspace.fs.readFile(uri);
            const textContent = Buffer.from(content).toString('utf8');
            
            if (this.hasConflictMarkers(textContent)) {
                const action = await vscode.window.showWarningMessage(
                    `Merge conflict detected in ${path.basename(uri.fsPath)}`,
                    'Resolve',
                    'Preview'
                );
                
                if (action === 'Resolve') {
                    await this.resolveFileConflicts(uri.fsPath);
                } else if (action === 'Preview') {
                    const doc = await vscode.workspace.openTextDocument(uri);
                    await vscode.window.showTextDocument(doc);
                }
            }
        } catch (error) {
            this.outputChannel.appendLine(`Error checking file ${uri.fsPath}: ${error}`);
        }
    }
    
    private async findConflictFiles(rootPath: string): Promise<string[]> {
        const conflictFiles: string[] = [];
        
        const searchFiles = async (dir: string) => {
            const files = await fs.promises.readdir(dir);
            
            for (const file of files) {
                const filePath = path.join(dir, file);
                const stat = await fs.promises.stat(filePath);
                
                if (stat.isDirectory() && !file.startsWith('.git')) {
                    await searchFiles(filePath);
                } else if (stat.isFile()) {
                    try {
                        const content = await fs.promises.readFile(filePath, 'utf8');
                        if (this.hasConflictMarkers(content)) {
                            conflictFiles.push(filePath);
                        }
                    } catch (error) {
                        // Skip binary files or files we can't read
                    }
                }
            }
        };
        
        await searchFiles(rootPath);
        return conflictFiles;
    }
    
    private hasConflictMarkers(content: string): boolean {
        return content.includes('<<<<<<<') && 
               content.includes('=======') && 
               content.includes('>>>>>>>');
    }
    
    private parseConflicts(content: string): ConflictMarkers[] {
        const lines = content.split('\n');
        const conflicts: ConflictMarkers[] = [];
        
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].startsWith('<<<<<<<')) {
                const start = i;
                let separator = -1;
                let end = -1;
                
                // Find separator and end
                for (let j = i + 1; j < lines.length; j++) {
                    if (lines[j].startsWith('=======')) {
                        separator = j;
                    } else if (lines[j].startsWith('>>>>>>>')) {
                        end = j;
                        break;
                    }
                }
                
                if (separator !== -1 && end !== -1) {
                    const currentContent = lines.slice(start + 1, separator).join('\n');
                    const incomingContent = lines.slice(separator + 1, end).join('\n');
                    
                    conflicts.push({
                        start,
                        separator,
                        end,
                        currentContent,
                        incomingContent
                    });
                    
                    i = end; // Skip to end of this conflict
                }
            }
        }
        
        return conflicts;
    }
    
    private optimizeConflicts(content: string, conflicts: ConflictMarkers[]): string {
        const lines = content.split('\n');
        const config = vscode.workspace.getConfiguration('mergeOptimizer');
        
        // Process conflicts in reverse order to maintain line numbers
        for (let i = conflicts.length - 1; i >= 0; i--) {
            const conflict = conflicts[i];
            const resolution = this.resolveConflict(conflict, config);
            
            // Replace the conflict block with the resolution
            lines.splice(conflict.start, conflict.end - conflict.start + 1, resolution);
        }
        
        return lines.join('\n');
    }
    
    private resolveConflict(conflict: ConflictMarkers, config: vscode.WorkspaceConfiguration): string {
        const { currentContent, incomingContent } = conflict;
        
        // Rule 1: Preserve comments
        if (config.get('preserveComments')) {
            const currentHasComments = this.hasComments(currentContent);
            const incomingHasComments = this.hasComments(incomingContent);
            
            if (currentHasComments && !incomingHasComments) {
                return currentContent;
            }
            if (incomingHasComments && !currentHasComments) {
                return incomingContent;
            }
        }
        
        // Rule 2: Prefer newer content (based on line count as proxy for recent changes)
        if (config.get('preferNewer')) {
            const currentLines = currentContent.split('\n').filter(line => line.trim());
            const incomingLines = incomingContent.split('\n').filter(line => line.trim());
            
            if (incomingLines.length > currentLines.length) {
                return incomingContent;
            }
        }
        
        // Rule 3: Merge if possible (simple concatenation for non-overlapping changes)
        if (this.canMerge(currentContent, incomingContent)) {
            return this.mergeContent(currentContent, incomingContent);
        }
        
        // Default: prefer current content
        return currentContent;
    }
    
    private hasComments(content: string): boolean {
        return content.includes('//') || content.includes('/*') || content.includes('#');
    }
    
    private canMerge(current: string, incoming: string): boolean {
        // Simple heuristic: if one is a subset of the other, we can merge
        return current.includes(incoming) || incoming.includes(current);
    }
    
    private mergeContent(current: string, incoming: string): string {
        // Simple merge: use the longer content (assuming it includes the shorter one)
        return current.length > incoming.length ? current : incoming;
    }
    
    private async resolveFileConflicts(filePath: string): Promise<boolean> {
        try {
            const content = await fs.promises.readFile(filePath, 'utf8');
            const conflicts = this.parseConflicts(content);
            
            if (conflicts.length === 0) {
                return false;
            }
            
            const resolved = this.optimizeConflicts(content, conflicts);
            await fs.promises.writeFile(filePath, resolved, 'utf8');
            
            this.outputChannel.appendLine(`Resolved ${conflicts.length} conflicts in ${filePath}`);
            return true;
            
        } catch (error) {
            this.outputChannel.appendLine(`Error resolving conflicts in ${filePath}: ${error}`);
            return false;
        }
    }
}

export function deactivate() {}