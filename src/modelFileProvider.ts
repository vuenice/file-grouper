import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

export class ModelFileProvider implements vscode.TreeDataProvider<ModelItem> {
    private _onDidChangeTreeData: vscode.EventEmitter<ModelItem | undefined | null | void> = new vscode.EventEmitter<ModelItem | undefined | null | void>();
    readonly onDidChangeTreeData: vscode.Event<ModelItem | undefined | null | void> = this._onDidChangeTreeData.event;

    // Cache for model names to avoid repeated file system operations
    private modelNameCache: Map<string, string> = new Map();
    private lastCacheUpdate: number = 0;
    private readonly CACHE_TTL = 5000; // 5 seconds cache TTL

    // Cache for file paths to model names for quick reverse lookup
    private filePathCache: Map<string, string> = new Map();
    private lastFilePathCacheUpdate: number = 0;

    constructor(private workspaceRoot: string | undefined) { }

    refresh(): void {
        this._onDidChangeTreeData.fire();
        // Clear cache when refreshing
        this.modelNameCache.clear();
        this.filePathCache.clear();
        this.lastCacheUpdate = 0;
        this.lastFilePathCacheUpdate = 0;
    }

    // Method to find a file item by its path
    findFileItem(filePath: string): ModelItem | undefined {
        if (!this.workspaceRoot || !filePath) {
            return undefined;
        }

        const normalizedFilePath = path.resolve(filePath);
        const normalizedWorkspaceRoot = path.resolve(this.workspaceRoot);

        // Check if the file is within the workspace
        if (!normalizedFilePath.startsWith(normalizedWorkspaceRoot)) {
            return undefined;
        }

        // Check file path cache first
        const relativePath = path.relative(this.workspaceRoot, normalizedFilePath);
        const fileName = path.basename(filePath);

        // Try to get model name from cache first
        let modelName = this.filePathCache.get(normalizedFilePath);

        if (!modelName) {
            modelName = this.extractModelNameFromPath(filePath);
            if (modelName) {
                this.filePathCache.set(normalizedFilePath, modelName);
            }
        }

        if (modelName) {
            return new ModelItem(
                fileName,
                vscode.TreeItemCollapsibleState.None,
                filePath,
                [],
                relativePath
            );
        }

        return undefined;
    }

    // Extract model name from file path
    public extractModelNameFromPath(filePath: string): string | undefined {
        const fileName = path.basename(filePath, path.extname(filePath));

        // Check cache first
        if (this.modelNameCache.has(fileName)) {
            return this.modelNameCache.get(fileName);
        }

        // Check if it's a model file
        if (filePath.includes(path.sep + 'app' + path.sep + 'Models' + path.sep)) {
            this.modelNameCache.set(fileName, fileName);
            return fileName;
        }

        // Check if it's a related file that starts with a model name
        const modelName = this.findModelNameForFile(fileName);
        if (modelName) {
            this.modelNameCache.set(fileName, modelName);
        }

        return modelName;
    }

    // Optimized method to find model name for a file
    private findModelNameForFile(fileName: string): string | undefined {
        // Check if cache needs updating
        const now = Date.now();
        if (now - this.lastCacheUpdate > this.CACHE_TTL) {
            this.updateModelNameCache();
            this.lastCacheUpdate = now;
        }

        // Check if it's a related file that starts with a model name
        const modelsPath = path.join(this.workspaceRoot!, 'app', 'Models');
        if (this.pathExists(modelsPath)) {
            const modelFiles = this.getFilesInDirectory(modelsPath);
            for (const modelFile of modelFiles) {
                if (modelFile.endsWith('.php')) {
                    const modelName = path.basename(modelFile, '.php');
                    if (fileName.startsWith(modelName)) {
                        return modelName;
                    }
                }
            }
        }

        return undefined;
    }

    // Update the model name cache
    private updateModelNameCache(): void {
        const modelsPath = path.join(this.workspaceRoot!, 'app', 'Models');
        if (this.pathExists(modelsPath)) {
            const modelFiles = this.getFilesInDirectory(modelsPath);
            for (const modelFile of modelFiles) {
                if (modelFile.endsWith('.php')) {
                    const modelName = path.basename(modelFile, '.php');
                    this.modelNameCache.set(modelName, modelName);
                }
            }
        }
    }

    // Pre-populate file path cache for better performance
    private populateFilePathCache(): void {
        const now = Date.now();
        if (now - this.lastFilePathCacheUpdate < this.CACHE_TTL) {
            return; // Cache is still fresh
        }

        const fileGroups = this.scanAndGroupFiles(this.workspaceRoot!);

        for (const [modelName, files] of Object.entries(fileGroups)) {
            for (const filePath of files) {
                this.filePathCache.set(filePath, modelName);
            }
        }

        this.lastFilePathCacheUpdate = now;
    }

    getTreeItem(element: ModelItem): vscode.TreeItem {
        return element;
    }

    getChildren(element?: ModelItem): Thenable<ModelItem[]> {
        if (!this.workspaceRoot) {
            vscode.window.showInformationMessage('No workspace folder open');
            return Promise.resolve([]);
        }

        if (element) {
            return Promise.resolve(this.getFilesForModel(element));
        } else {
            return Promise.resolve(this.getModelGroups());
        }
    }

    private getModelGroups(): ModelItem[] {
        const modelsPath = path.join(this.workspaceRoot!, 'app', 'Models');

        if (!this.pathExists(modelsPath)) {
            vscode.window.showInformationMessage('No app/Models folder found in workspace');
            return [];
        }

        const fileGroups = this.scanAndGroupFiles(this.workspaceRoot!);

        // Populate file path cache for better performance
        this.populateFilePathCache();

        const groups: ModelItem[] = [];

        for (const [modelName, files] of Object.entries(fileGroups)) {
            groups.push(new ModelItem(
                modelName,
                vscode.TreeItemCollapsibleState.Collapsed,
                undefined,
                files as string[]
            ));
        }

        return groups.sort((a, b) => a.label!.toString().localeCompare(b.label!.toString()));
    }

    private getFilesForModel(model: ModelItem): ModelItem[] {
        const items: ModelItem[] = [];

        for (const filePath of model.files) {
            const fileName = path.basename(filePath);
            const relativePath = path.relative(this.workspaceRoot!, filePath);

            items.push(new ModelItem(
                fileName,
                vscode.TreeItemCollapsibleState.None,
                filePath,
                [],
                relativePath
            ));
        }

        return items;
    }

    private scanAndGroupFiles(rootPath: string): Record<string, string[]> {
        const groups: Record<string, string[]> = {};
        const modelsPath = path.join(rootPath, 'app', 'Models');

        const modelFiles = this.pathExists(modelsPath) ? this.getFilesInDirectory(modelsPath) : [];

        for (const file of modelFiles) {
            if (file.endsWith('.php')) {
                const baseName = path.basename(file, '.php');
                if (!groups[baseName]) {
                    groups[baseName] = [];
                }
                groups[baseName].push(file);
            }
        }

        const directories = [
            path.join(rootPath, 'app', 'Http', 'Controllers'),
            path.join(rootPath, 'app', 'Http', 'Requests'),
            path.join(rootPath, 'resources', 'views'),
            path.join(rootPath, 'database', 'migrations'),
            path.join(rootPath, 'database', 'factories'),
            path.join(rootPath, 'database', 'seeders'),
            rootPath
        ];

        for (const dir of directories) {
            if (this.pathExists(dir)) {
                this.scanDirectoryForRelatedFiles(dir, groups);
            }
        }

        const finalGroups: Record<string, string[]> = {};
        for (const [key, files] of Object.entries(groups)) {
            if (files.length > 0) {
                finalGroups[key] = files;
            }
        }

        return finalGroups;
    }

    private scanDirectoryForRelatedFiles(dir: string, groups: Record<string, string[]>): void {
        const files = this.getFilesInDirectory(dir);

        for (const file of files) {
            const fileName = path.basename(file);

            for (const modelName of Object.keys(groups)) {
                // Only check if the file starts with the exact model name
                if (fileName.startsWith(modelName)) {
                    if (!groups[modelName].includes(file)) {
                        groups[modelName].push(file);
                    }
                    break;
                }
            }
        }
    }

    private getFilesInDirectory(dir: string): string[] {
        const files: string[] = [];
        const gitignorePatterns = this.getGitignorePatterns(dir);

        try {
            const entries = fs.readdirSync(dir, { withFileTypes: true });

            for (const entry of entries) {
                const fullPath = path.join(dir, entry.name);
                const relativePath = path.relative(this.workspaceRoot!, fullPath);

                // Skip if file/folder matches gitignore patterns
                if (this.shouldIgnore(relativePath, gitignorePatterns)) {
                    continue;
                }

                if (entry.isDirectory()) {
                    if (!entry.name.startsWith('.') && entry.name !== 'node_modules' && entry.name !== 'vendor') {
                        files.push(...this.getFilesInDirectory(fullPath));
                    }
                } else if (entry.isFile()) {
                    files.push(fullPath);
                }
            }
        } catch (error) {
            console.error(`Error reading directory ${dir}:`, error);
        }

        return files;
    }

    private getGitignorePatterns(dir: string): string[] {
        const gitignorePath = path.join(this.workspaceRoot!, '.gitignore');
        const patterns: string[] = [];

        if (this.pathExists(gitignorePath)) {
            try {
                const content = fs.readFileSync(gitignorePath, 'utf8');
                const lines = content.split('\n');

                for (const line of lines) {
                    const trimmed = line.trim();
                    if (trimmed && !trimmed.startsWith('#')) {
                        patterns.push(trimmed);
                    }
                }
            } catch (error) {
                console.error('Error reading .gitignore:', error);
            }
        }

        return patterns;
    }

    private shouldIgnore(relativePath: string, patterns: string[]): boolean {
        const normalizedPath = relativePath.replace(/\\/g, '/'); // Normalize path separators

        for (const pattern of patterns) {
            if (this.matchesPattern(normalizedPath, pattern)) {
                return true;
            }
        }

        return false;
    }

    private matchesPattern(path: string, pattern: string): boolean {
        // Simple pattern matching for common gitignore patterns
        if (pattern.includes('*')) {
            const regex = new RegExp(pattern.replace(/\*/g, '.*').replace(/\./g, '\\.'));
            return regex.test(path);
        } else if (pattern.endsWith('/')) {
            // Directory pattern
            return path.startsWith(pattern) || path.includes('/' + pattern);
        } else {
            // Exact file/directory match
            return path === pattern || path.endsWith('/' + pattern);
        }
    }

    // private toSnakeCase(str: string): string {
    //     return str
    //         .replace(/([A-Z])/g, '_$1')
    //         .toLowerCase()
    //         .replace(/^_/, '');
    // }

    // private pluralize(str: string): string {
    //     if (str.endsWith('y')) {
    //         return str.slice(0, -1) + 'ies';
    //     } else if (str.endsWith('s') || str.endsWith('x') || str.endsWith('ch') || str.endsWith('sh')) {
    //         return str + 'es';
    //     } else {
    //         return str + 's';
    //     }
    // }

    private pathExists(p: string): boolean {
        try {
            fs.accessSync(p);
        } catch (err) {
            return false;
        }
        return true;
    }
}

export class ModelItem extends vscode.TreeItem {
    constructor(
        public readonly label: string,
        public readonly collapsibleState: vscode.TreeItemCollapsibleState,
        public readonly filePath?: string,
        public readonly files: string[] = [],
        public readonly description?: string
    ) {
        super(label, collapsibleState);

        this.tooltip = this.filePath || `${this.label} (${this.files.length} files)`;

        if (this.filePath) {
            this.command = {
                command: 'modelFileGrouper.openFile',
                title: 'Open File',
                arguments: [this.filePath]
            };
            this.contextValue = 'file';

            const ext = path.extname(this.filePath).toLowerCase();
            if (ext === '.php') {
                this.iconPath = new vscode.ThemeIcon('file-code');
            } else if (ext === '.blade.php') {
                this.iconPath = new vscode.ThemeIcon('file');
            } else if (ext === '.js' || ext === '.ts') {
                this.iconPath = new vscode.ThemeIcon('file-code');
            } else {
                this.iconPath = vscode.ThemeIcon.File;
            }
        } else {
            this.contextValue = 'model';
            this.iconPath = new vscode.ThemeIcon('folder');
        }
    }
}