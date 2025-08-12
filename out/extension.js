"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deactivate = exports.activate = void 0;
const vscode = require("vscode");
const modelFileProvider_1 = require("./modelFileProvider");
function activate(context) {
    const workspaceRoot = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0
        ? vscode.workspace.workspaceFolders[0].uri.fsPath
        : undefined;
    const modelFileProvider = new modelFileProvider_1.ModelFileProvider(workspaceRoot);
    const treeView = vscode.window.createTreeView('modelFileGrouper', {
        treeDataProvider: modelFileProvider,
        showCollapseAll: true
    });
    vscode.commands.registerCommand('modelFileGrouper.refresh', () => {
        modelFileProvider.refresh();
    });
    vscode.commands.registerCommand('modelFileGrouper.openFile', (filePath) => {
        vscode.workspace.openTextDocument(filePath).then(doc => {
            vscode.window.showTextDocument(doc);
        });
    });
    // Command to manually select the current file in the tree view
    vscode.commands.registerCommand('modelFileGrouper.selectCurrentFile', () => {
        selectCurrentFileInTree();
    });
    // Function to select the current file in the tree view
    const selectCurrentFileInTree = () => {
        const startTime = performance.now();
        const activeEditor = vscode.window.activeTextEditor;
        if (activeEditor && activeEditor.document.uri.scheme === 'file') {
            const filePath = activeEditor.document.uri.fsPath;
            // Try to find the file item immediately
            let fileItem = modelFileProvider.findFileItem(filePath);
            if (fileItem) {
                // Reveal and select the file item in the tree view
                treeView.reveal(fileItem, { select: true, focus: false });
                const endTime = performance.now();
                console.log(`File selection completed in ${(endTime - startTime).toFixed(2)}ms`);
            }
            else {
                // If file item not found immediately, try again after a short delay
                // This handles cases where the tree view might still be loading
                setTimeout(() => {
                    fileItem = modelFileProvider.findFileItem(filePath);
                    if (fileItem) {
                        treeView.reveal(fileItem, { select: true, focus: false });
                        const endTime = performance.now();
                        console.log(`File selection completed (delayed) in ${(endTime - startTime).toFixed(2)}ms`);
                    }
                }, 50);
            }
        }
    };
    // Debounced version of selectCurrentFileInTree to avoid excessive calls
    let selectionTimeout;
    const debouncedSelectCurrentFile = () => {
        if (selectionTimeout) {
            clearTimeout(selectionTimeout);
        }
        selectionTimeout = setTimeout(() => {
            selectCurrentFileInTree();
        }, 10); // Very short delay to batch rapid editor changes
    };
    // Listen for active text editor changes
    context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor((editor) => {
        if (editor) {
            debouncedSelectCurrentFile();
        }
    }));
    // Select current file on initial activation
    selectCurrentFileInTree();
    const fileWatcher = vscode.workspace.createFileSystemWatcher('**/*');
    fileWatcher.onDidCreate(() => modelFileProvider.refresh());
    fileWatcher.onDidDelete(() => modelFileProvider.refresh());
    fileWatcher.onDidChange(() => modelFileProvider.refresh());
    context.subscriptions.push(fileWatcher);
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
        modelFileProvider.refresh();
    });
}
exports.activate = activate;
function deactivate() { }
exports.deactivate = deactivate;
//# sourceMappingURL=extension.js.map