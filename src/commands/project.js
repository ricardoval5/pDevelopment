import inquirer from 'inquirer';
import chalk from 'chalk';
import ora from 'ora';
import { format } from 'date-fns';
import { loadConfig } from '../config.js';
import {
  queryDatabase,
  createPage,
  updatePage,
  getPage,
  getPropText,
  titleProp,
  richTextProp,
  selectProp,
  dateProp,
  numberProp,
} from '../notion/queries.js';

const STATUS_COLORS = {
  Planning: 'blue',
  Active: 'green',
  'On Hold': 'yellow',
  Complete: 'gray',
};

const PRIORITY_COLORS = {
  P0: 'red',
  P1: 'yellow',
  P2: 'cyan',
  P3: 'blue',
};

function colorStatus(s) {
  const c = STATUS_COLORS[s] || 'white';
  return chalk[c] ? chalk[c](s) : s;
}

function colorPriority(p) {
  const c = PRIORITY_COLORS[p] || 'white';
  return chalk[c] ? chalk[c](p) : p;
}

function progressBar(pct) {
  const filled = Math.round((pct / 100) * 20);
  return '[' + '█'.repeat(filled) + '░'.repeat(20 - filled) + '] ' + pct + '%';
}

/**
 * pm project create — interactive wizard
 */
export async function projectCreate() {
  const config = loadConfig();

  const answers = await inquirer.prompt([
    {
      type: 'input',
      name: 'name',
      message: 'Project name:',
      validate: (v) => v.trim().length > 0 || 'Name is required',
    },
    {
      type: 'list',
      name: 'status',
      message: 'Status:',
      choices: ['Planning', 'Active', 'On Hold', 'Complete'],
      default: 'Planning',
    },
    {
      type: 'list',
      name: 'priority',
      message: 'Priority:',
      choices: ['P0', 'P1', 'P2', 'P3'],
      default: 'P2',
    },
    {
      type: 'input',
      name: 'dueDate',
      message: 'Due date (YYYY-MM-DD, or blank):',
      validate: (v) => {
        if (!v) return true;
        return /^\d{4}-\d{2}-\d{2}$/.test(v) || 'Use YYYY-MM-DD format';
      },
    },
    {
      type: 'input',
      name: 'description',
      message: 'Description (optional):',
    },
    {
      type: 'input',
      name: 'tags',
      message: 'Tags (comma-separated, optional):',
    },
    {
      type: 'number',
      name: 'progress',
      message: 'Progress % (0–100):',
      default: 0,
      validate: (v) => (v >= 0 && v <= 100) || 'Must be 0–100',
    },
  ]);

  const spinner = ora('Creating project in Notion...').start();

  try {
    const tags = answers.tags
      ? answers.tags.split(',').map((t) => ({ name: t.trim() })).filter((t) => t.name)
      : [];

    const page = await createPage(config.projectsDbId, {
      Name: titleProp(answers.name),
      Status: selectProp(answers.status),
      Priority: selectProp(answers.priority),
      'Due Date': dateProp(answers.dueDate || null),
      Description: richTextProp(answers.description || ''),
      Tags: { multi_select: tags },
      Progress: numberProp(answers.progress ?? 0),
    });

    // Auto-generate 3 starter tasks
    const starterTasks = ['Define scope and requirements', 'Create initial design/plan', 'Set up project structure'];
    for (const taskName of starterTasks) {
      await createPage(config.tasksDbId, {
        'Task Name': titleProp(taskName),
        Project: { relation: [{ id: page.id }] },
        Status: selectProp('Backlog'),
        Priority: selectProp(answers.priority),
      });
    }

    spinner.succeed(chalk.green(`Project "${answers.name}" created successfully!`));
    console.log(chalk.dim(`  ID: ${page.id}`));
    console.log(chalk.dim(`  3 starter tasks added to Backlog.`));
  } catch (err) {
    spinner.fail(chalk.red('Failed to create project'));
    console.error(chalk.red(err.message));
    process.exit(1);
  }
}

/**
 * pm project list — show all non-complete projects
 */
export async function projectList() {
  const config = loadConfig();
  const spinner = ora('Fetching projects...').start();

  try {
    const pages = await queryDatabase(
      config.projectsDbId,
      {
        property: 'Status',
        select: { does_not_equal: 'Complete' },
      },
      [{ property: 'Priority', direction: 'ascending' }]
    );
    spinner.stop();

    if (pages.length === 0) {
      console.log(chalk.yellow('No active projects found.'));
      console.log(chalk.dim('Run: pm project create'));
      return;
    }

    console.log(chalk.bold('\n  Active Projects\n'));
    const rows = pages.map((p) => {
      const name = getPropText(p, 'Name') || getPropText(p, 'name') || '(untitled)';
      const status = getPropText(p, 'Status');
      const priority = getPropText(p, 'Priority');
      const dueDate = getPropText(p, 'Due Date');
      const progress = p.properties['Progress']?.number ?? 0;
      const shortId = p.id.replace(/-/g, '').slice(0, 8);
      return { shortId, name, status, priority, dueDate, progress };
    });

    const maxName = Math.min(40, Math.max(...rows.map((r) => r.name.length), 10));

    console.log(
      chalk.bold(
        '  ' +
          'ID'.padEnd(10) +
          'Name'.padEnd(maxName + 2) +
          'Status'.padEnd(12) +
          'Priority'.padEnd(10) +
          'Due'.padEnd(14) +
          'Progress'
      )
    );
    console.log('  ' + '─'.repeat(maxName + 58));

    for (const r of rows) {
      console.log(
        '  ' +
          chalk.dim(r.shortId).padEnd(18) +
          r.name.padEnd(maxName + 2).slice(0, maxName + 2) +
          colorStatus(r.status).padEnd(20) +
          colorPriority(r.priority).padEnd(18) +
          (r.dueDate || '—').padEnd(14) +
          progressBar(r.progress)
      );
    }
    console.log('');
    console.log(chalk.dim(`  ${rows.length} project(s) shown. Use full page IDs from Notion for updates.`));
  } catch (err) {
    spinner.fail(chalk.red('Failed to fetch projects'));
    console.error(chalk.red(err.message));
    process.exit(1);
  }
}

/**
 * pm project update <id> — update project fields
 */
export async function projectUpdate(id) {
  const spinner = ora('Fetching project...').start();
  let page;

  try {
    page = await getPage(id);
    spinner.stop();
  } catch (err) {
    spinner.fail(chalk.red(`Could not fetch page: ${err.message}`));
    process.exit(1);
  }

  const current = {
    name: getPropText(page, 'Name'),
    status: getPropText(page, 'Status'),
    priority: getPropText(page, 'Priority'),
    dueDate: getPropText(page, 'Due Date'),
    description: getPropText(page, 'Description'),
    progress: page.properties['Progress']?.number ?? 0,
  };

  console.log(chalk.bold(`\nUpdating: ${current.name || id}\n`));

  const answers = await inquirer.prompt([
    {
      type: 'input',
      name: 'name',
      message: 'Project name:',
      default: current.name,
    },
    {
      type: 'list',
      name: 'status',
      message: 'Status:',
      choices: ['Planning', 'Active', 'On Hold', 'Complete'],
      default: current.status || 'Planning',
    },
    {
      type: 'list',
      name: 'priority',
      message: 'Priority:',
      choices: ['P0', 'P1', 'P2', 'P3'],
      default: current.priority || 'P2',
    },
    {
      type: 'input',
      name: 'dueDate',
      message: 'Due date (YYYY-MM-DD, or blank to clear):',
      default: current.dueDate,
      validate: (v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v) || 'Use YYYY-MM-DD',
    },
    {
      type: 'input',
      name: 'description',
      message: 'Description:',
      default: current.description,
    },
    {
      type: 'number',
      name: 'progress',
      message: 'Progress % (0–100):',
      default: current.progress,
      validate: (v) => (v >= 0 && v <= 100) || 'Must be 0–100',
    },
  ]);

  const spinner2 = ora('Updating project...').start();
  try {
    await updatePage(id, {
      Name: titleProp(answers.name),
      Status: selectProp(answers.status),
      Priority: selectProp(answers.priority),
      'Due Date': dateProp(answers.dueDate || null),
      Description: richTextProp(answers.description || ''),
      Progress: numberProp(answers.progress ?? current.progress),
    });
    spinner2.succeed(chalk.green('Project updated successfully!'));
  } catch (err) {
    spinner2.fail(chalk.red('Update failed'));
    console.error(chalk.red(err.message));
    process.exit(1);
  }
}
