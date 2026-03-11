#!/usr/bin/env node
import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { setupWorkspace } from '../src/setup/workspace.js';
import { setupDashboard } from '../src/setup/dashboard.js';
import { saveConfig, loadConfig, configExists } from '../src/config.js';
import { projectCreate, projectList, projectUpdate } from '../src/commands/project.js';
import { taskAdd, taskList, taskDone } from '../src/commands/task.js';
import { standupEntry, standupShow } from '../src/commands/standup.js';
import { milestoneAdd, milestoneStatus } from '../src/commands/milestone.js';
import { generateReport } from '../src/commands/report.js';
import { sync } from '../src/commands/sync.js';

const program = new Command();

program
  .name('pm')
  .description('Notion-powered project management CLI')
  .version('1.0.0');

// ─── pm setup ────────────────────────────────────────────────────────────────
program
  .command('setup')
  .description('Scaffold Notion databases and Project Hub dashboard')
  .option('--force', 'Re-run setup even if config already exists')
  .action(async (opts) => {
    if (configExists() && !opts.force) {
      console.log(chalk.yellow('Setup has already been run (.pm-config.json exists).'));
      console.log(chalk.dim('Use --force to re-run and create new databases.'));
      process.exit(0);
    }

    console.log(chalk.bold('\n🚀 Setting up your Notion workspace...\n'));
    const spinner = ora('Starting setup...').start();

    try {
      // Phase 1: Create databases
      const dbIds = await setupWorkspace(spinner);

      // Phase 2: Create dashboard
      const hubPageId = await setupDashboard({ ...dbIds }, spinner);

      // Save config
      const config = { ...dbIds, hubPageId };
      saveConfig(config);
      spinner.stop();

      console.log(chalk.bold.green('\n✅ Setup complete!\n'));
      console.log(chalk.bold('Databases created:'));
      console.log(`  📁 Projects:       ${chalk.dim(config.projectsDbId)}`);
      console.log(`  ✅ Tasks:          ${chalk.dim(config.tasksDbId)}`);
      console.log(`  🏁 Milestones:     ${chalk.dim(config.milestonesDbId)}`);
      console.log(`  👥 Team Members:   ${chalk.dim(config.teamMembersDbId)}`);
      console.log(`  📋 Weekly Standup: ${chalk.dim(config.standupDbId)}`);
      console.log(`\n  📊 Project Hub:    ${chalk.dim(config.hubPageId)}`);
      console.log('');
      console.log(chalk.cyan('Next steps:'));
      console.log('  1. Open Notion and navigate to your "📊 Project Hub" page');
      console.log('  2. Add Board/Calendar/Gallery views to each database section');
      console.log('  3. Share each database with your team');
      console.log('  4. Run: pm project create');
      console.log('');
    } catch (err) {
      spinner.fail(chalk.red('Setup failed'));
      console.error(chalk.red(err.message));
      if (err.body) console.error(chalk.dim(JSON.stringify(err.body, null, 2)));
      process.exit(1);
    }
  });

// ─── pm project ──────────────────────────────────────────────────────────────
const projectCmd = program
  .command('project')
  .description('Manage projects');

projectCmd
  .command('create')
  .description('Create a new project (interactive wizard)')
  .action(projectCreate);

projectCmd
  .command('list')
  .description('List all active projects')
  .action(projectList);

projectCmd
  .command('update <id>')
  .description('Update a project by its Notion page ID')
  .action(projectUpdate);

// ─── pm task ─────────────────────────────────────────────────────────────────
const taskCmd = program
  .command('task')
  .description('Manage tasks');

taskCmd
  .command('add')
  .description('Add a task to a project (interactive prompt)')
  .action(taskAdd);

taskCmd
  .command('list')
  .description('List tasks, optionally filtered by project')
  .option('--project <id>', 'Filter by project page ID')
  .action((opts) => taskList(opts.project));

taskCmd
  .command('done <id>')
  .description('Mark a task as complete')
  .action(taskDone);

// ─── pm standup ──────────────────────────────────────────────────────────────
// `pm standup` runs the entry wizard; `pm standup show` shows the week view
const standupCmd = program
  .command('standup')
  .description('Enter today\'s standup (interactive wizard), or use subcommands')
  .action(standupEntry);

standupCmd
  .command('show')
  .description('Show this week\'s standups')
  .option('--week', 'Show standups from the last 7 days (default)', true)
  .action(standupShow);

// ─── pm milestone ────────────────────────────────────────────────────────────
const milestoneCmd = program
  .command('milestone')
  .description('Manage milestones');

milestoneCmd
  .command('add')
  .description('Add a milestone to a project')
  .action(milestoneAdd);

milestoneCmd
  .command('status')
  .description('Show milestone health for all active projects')
  .action(milestoneStatus);

// ─── pm report ───────────────────────────────────────────────────────────────
program
  .command('report')
  .description('Generate a Markdown summary report for a project')
  .requiredOption('--project <id>', 'Project page ID')
  .action((opts) => generateReport(opts.project));

// ─── pm sync ─────────────────────────────────────────────────────────────────
program
  .command('sync')
  .description('Validate DB schema and fix any missing properties')
  .action(sync);

// ─── Help footer ──────────────────────────────────────────────────────────────
program.addHelpText('after', `
Examples:
  pm setup                          # First-time workspace setup
  pm project create                 # Create a new project
  pm project list                   # List active projects
  pm project update <page-id>       # Update a project
  pm task add                       # Add a task
  pm task list --project <page-id>  # List tasks for a project
  pm task done <page-id>            # Mark task complete
  pm standup                        # Daily standup wizard
  pm standup show                   # View this week's standups
  pm milestone add                  # Add a milestone
  pm milestone status               # View milestone health
  pm report --project <page-id>     # Generate project report
  pm sync                           # Validate and repair DB schemas
`);

program.parseAsync(process.argv).catch((err) => {
  console.error(chalk.red(err.message));
  process.exit(1);
});
