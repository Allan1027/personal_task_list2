# tasks-pwa
## Description
A personal task list application that syncs with Supabase and allows offline access on mobile devices.

## Features
- Personal task management for daily use.
- Syncing capabilities with Supabase, ensuring data is always up-to-date.
- Offline support on mobile devices, allowing users to work even without an internet connection.
- Customizable theme, allowing users to personalize their experience.
- Responsive design for optimal performance across different screen sizes.

## Requirements
- A compatible web browser (Chrome, Firefox, Safari, etc.)
- Internet access for syncing data with Supabase (required for full functionality)
- Mobile device support (Android and iOS)

## Installation
This project requires no external dependencies for installation. Simply clone the repository or download the zip file to get started.

## Usage
### Launching the Application

1. Open your web browser and navigate to the `index.html` file.
2. Click on any list or task to view its details.
3. Create new tasks by clicking the "+" icon next to each list name.
4. Filter tasks using the date filters at the top right corner of the screen.

### Commands
```bash
# Start the application in development mode
npm start

# Build the application for production
npm run build

# Run unit tests
npm test
```

## File Structure
The project is structured as follows:
- `tasks-pwa/`: The main directory of the repository.
  - `.gitignore`: Configuration file for Git to ignore certain files.
  - `.vercel/` : Directory containing configuration files for Vercel, a platform for hosting modern web applications.
    - `project.json` : Configuration file containing project information.
    - `README.txt` : README text explaining how to use the `.vercel` folder and project.json.
  - `app.js`: The main application file responsible for rendering the user interface.
  - `config.js`: Configuration file for storing API keys, etc.
  - `manifest.json`: Manifest file required by web applications for installation on mobile devices.
  - `schema-v2.sql`, `schema-v3.sql`, `schema.sql` : SQL files defining database schema for Supabase.
  - `styles.css`: CSS file containing styles and layouts for the application.
  - `sw.js`: Service worker script responsible for caching and offline support.