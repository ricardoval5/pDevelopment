import inquirer from 'inquirer';
import chalk from 'chalk';
import ora from 'ora';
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
  relationProp,
} from '../notion/queries.js';

const STATUS_COLORS = {
  Backlog: 'gray',
  'In Progress': 'blue',
  'In Review': 'yellow',
  Done: 'green',
  Blocked: 'red',
};

function colorStatus(s) {
  const c = STATUS_COLORS[s];
  if (!c) return s;
  return chalk[c] ? chalk[c](s) : s;
}

/**
 * pm task add — interactive wizard
 */
export async function taskAdd() {
  const config = loadConfig();

  // Fetch projects for selection
  const projectSpinner = ora('Loading projects...').start();
  let projectPages;
  try {
    projectPages = await queryDatabase(config.projectsDbId, {
      property: 'Status',
      select: { does_not_equal: 'Complete' },
    });
    projectSpinner.stop();
  } catch (err) {
    projectSpinner.fail(chalk.red('Failed to load projects'));
    console.error(chalk.red(err.message));
    process.exit(1);
  }

  if (projectPages.length === 0) {
    console.log(chalk.yellow('No active projects found. Create a project first: pm project create'));
    return;
  }

  const projectChoices = projectPages.map((p) => ({
    name: getPropText(p, 'Name') || '(untitled)',
    value: p.id,
  }));

  const answers = await inquirer.prompt([
    {
      type: 'list',
      name: 'projectId',
      message: 'Project:',
      choices: projectChoices,
    },
    {
      type: 'input',
      name: 'taskName',
      message: 'Task name:',
      validate: (v) => v.trim().length > 0 || 'Task name is required',
    },
    {
      type: 'list',
      name: 'status',
      message: 'Status:',
      choices: ['Backlog', 'In Progress', 'In Review', 'Done', 'Blocked'],
      default: 'Backlog',
    },
    {
      type: 'list',
      name: 'priority',
      message: 'Priority:',
      choices: ['P0', 'P1', 'P2', 'P3'],
      default: 'P2',
    },
    {
      type: 'list',
      name: 'effort',
      message: 'Effort:',
      choices: ['XS', 'S', 'M', 'L', 'XL'],
      default: 'M',
    },
    {
      type: 'input',
      name: 'dueDate',
      message: 'Due date (YYYY-MM-DD, or blank):',
      validate: (v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v) || 'Use YYYY-MM-DD',
    },
    {
      type: 'input',
      name: 'notes',
      message: 'Notes (optional):',
    },
  ]);

  const spinner = ora('Creating task...').start();
  try {
    const page = await createPage(config.tasksDbId, {
      'Task Name': titleProp(answers.taskName),
      Project: relationProp(answers.projectId),
      Status: selectProp(answers.status),
      Priority: selectProp(answers.priority),
      Effort: selectProp(answers.effort),
      'Due Date': dateProp(answers.dueDate || null),
      Notes: richTextProp(answers.notes || ''),
    });
    spinner.succeed(chalk.green(`Task "${answers.taskName}" created!`));
    console.log(chalk.dim(`  ID: ${page.id}`));
  } catch (err) {
    spinner.fail(chalk.red('Failed to create task'));
    console.error(chalk.red(err.message));
    process.exit(1);
  }
}

/**
 * pm task list [--project <id>] — list tasks, optionally filtered by project
 */
export async function taskList(projectId) {
  const config = loadConfig();
  const spinner = ora('Fetching tasks...').start();

  try {
    let filter;
    if (projectId) {
      filter = {
        property: 'Project',
        relation: { contains: projectId },
      };
    }

    const pages = await queryDatabase(
      config.tasksDbId,
      filter,
      [{ property: 'Status', direction: 'ascending' }]
    );
    spinner.stop();

    if (pages.length === 0) {
      console.log(chalk.yellow('No tasks found.'));
      return;
    }

    // Group by status
    const groups = {};
    for (const p of pages) {
      const status = getPropText(p, 'Status') || 'Unknown';
      if (!groups[status]) groups[status] = [];
      groups[status].push(p);
    }

    const STATUS_ORDER = ['Blocked', 'In Progress', 'In Review', 'Backlog', 'Done'];

    for (const status of [...STATUS_ORDER, ...Object.keys(groups).filter((s) => !STATUS_ORDER.includes(s))]) {
      if (!groups[status]) continue;
      console.log('\n  ' + colorStatus(status) + chalk.dim(` (${groups[status].length})`));
      console.log('  ' + '─'.repeat(60));
      for (const p of groups[status]) {
        const name = getPropText(p, 'Task Name') || '(untitled)';
        const priority = getPropText(p, 'Priority');
        const effort = getPropText(p, 'Effort');
        const dueDate = getPropText(p, 'Due Date');
        const shortId = p.id.replace(/-/g, '').slice(0, 8);
        console.log(
          `  ${chalk.dim(shortId)}  ${name.padEnd(40).slice(0, 40)}  ` +
            `${chalk.yellow(priority || '—').padEnd(10)}  ` +
            `${chalk.cyan(effort || '—').padEnd(6)}  ` +
            `${chalk.dim(dueDate || '—')}`
        );
      }
    }
    console.log('');
  } catch (err) {
    spinner.fail(chalk.red('Failed to fetch tasks'));
    console.error(chalk.red(err.message));
    process.exit(1);
  }
}

/**
 * pm task done <id> — mark task complete
 */
export async function taskDone(id) {
  const spinner = ora('Marking task as done...').start();
  try {
    const page = await getPage(id);
    const existingNotes = getPropText(page, 'Notes');
    const timestamp = new Date().toISOString();
    const updatedNotes = existingNotes
      ? `${existingNotes}\n\n✅ Completed: ${timestamp}`
      : `✅ Completed: ${timestamp}`;

    await updatePage(id, {
      Status: selectProp('Done'),
      Notes: richTextProp(updatedNotes),
    });

    const taskName = getPropText(page, 'Task Name') || id;
    spinner.succeed(chalk.green(`"${taskName}" marked as Done!`));
    console.log(chalk.dim(`  Completed at: ${timestamp}`));
  } catch (err) {
    spinner.fail(chalk.red('Failed to update task'));
    console.error(chalk.red(err.message));
    process.exit(1);
  }
}
