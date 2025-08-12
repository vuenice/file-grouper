# Model File Grouper

A VS Code extension that groups related files by model name from your Laravel project's `app/Models` directory.

## Features

- Automatically scans your workspace for model files in `app/Models`
- Groups related files including:
  - Controllers (e.g., UserController)
  - Form Requests (e.g., UserCreateRequest, UserUpdateRequest)
  - Views (e.g., users.blade.php)
  - Migrations (e.g., create_users_table)
  - Factories and Seeders
  - Any other files matching the model name pattern
- Displays grouped files in a dedicated sidebar
- **Auto-selects the currently opened file in the tree view**
- Auto-refreshes when files are created, modified, or deleted
- Click on any file to open it directly

## Installation

1. Clone this repository into your extensions folder
2. Run `npm install` in the extension directory
3. Run `npm run compile` to build the extension
4. Press F5 in VS Code to test the extension in a new window

## Usage

1. Open a Laravel project in VS Code
2. The "Model Files" view will appear in the Explorer sidebar
3. **When you open a file, it will automatically be selected in the tree view**
4. Expand any model group to see all related files
5. Click the refresh button to manually update the file list
6. **Use Ctrl+Shift+S or right-click menu to manually select the current file**

## Commands

- `modelFileGrouper.refresh` - Refresh the file list
- `modelFileGrouper.openFile` - Open a specific file
- `modelFileGrouper.selectCurrentFile` - Manually select the currently opened file in the tree view

## Keyboard Shortcuts

- `Ctrl+Shift+S` - Select current file in tree view (when Model Files view is active)

## Development

To develop this extension:

1. Run `npm install` to install dependencies
2. Run `npm run watch` for automatic compilation during development
3. Press F5 to launch a new VS Code window with the extension loaded
4. Make changes and reload the window to test