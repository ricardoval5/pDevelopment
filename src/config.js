import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import chalk from 'chalk';

const CONFIG_FILE = join(process.cwd(), '.pm-config.json');

/**
 * Load the local .pm-config.json.
 * Exits with error if the file doesn't exist.
 * @returns {{ projectsDbId, tasksDbId, milestonesDbId, teamMembersDbId, standupDbId, hubPageId }}
 */
export function loadConfig() {
  if (!existsSync(CONFIG_FILE)) {
    console.error(chalk.red('Error: .pm-config.json not found.'));
    console.error(chalk.yellow('Run ' + chalk.bold('pm setup') + ' first to scaffold your Notion workspace.'));
    process.exit(1);
  }
  try {
    return JSON.parse(readFileSync(CONFIG_FILE, 'utf8'));
  } catch {
    console.error(chalk.red('Error: .pm-config.json is invalid JSON. Re-run pm setup.'));
    process.exit(1);
  }
}

/**
 * Save config data to .pm-config.json.
 * @param {object} data
 */
export function saveConfig(data) {
  writeFileSync(CONFIG_FILE, JSON.stringify(data, null, 2), 'utf8');
}

/**
 * Check if config exists (non-fatal).
 */
export function configExists() {
  return existsSync(CONFIG_FILE);
}
