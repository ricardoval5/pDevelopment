import inquirer from 'inquirer';
import chalk from 'chalk';
import ora from 'ora';
import { loadConfig } from '../config.js';
import {
  queryDatabase,
  createPage,
  getPropText,
  titleProp,
  richTextProp,
  selectProp,
  dateProp,
  relationProp,
} from '../notion/queries.js';

const STATUS_COLORS = {
  Upcoming: 'blue',
  'At Risk': 'yellow',
  Achieved: 'green',
  Missed: 'red',
};

function colorStatus(s) {
  const c = STATUS_COLORS[s];
  if (!c) return s;
  return chalk[c] ? chalk[c](s) : s;
}

/**
 * pm milestone add — add a milestone to a project
 */
export async function milestoneAdd() {
  const config = loadConfig();

  const spinner = ora('Loading projects...').start();
  let projects;
  try {
    projects = await queryDatabase(config.projectsDbId, {
      property: 'Status',
      select: { does_not_equal: 'Complete' },
    });
    spinner.stop();
  } catch (err) {
    spinner.fail(chalk.red('Failed to load projects'));
    console.error(chalk.red(err.message));
    process.exit(1);
  }

  if (projects.length === 0) {
    console.log(chalk.yellow('No active projects found.'));
    return;
  }

  const projectChoices = projects.map((p) => ({
    name: getPropText(p, 'Name'),
    value: p.id,
  }));

  const answers = await inquirer.prompt([
    {
      type: 'input',
      name: 'name',
      message: 'Milestone name:',
      validate: (v) => v.trim().length > 0 || 'Name is required',
    },
    {
      type: 'list',
      name: 'projectId',
      message: 'Project:',
      choices: projectChoices,
    },
    {
      type: 'input',
      name: 'targetDate',
      message: 'Target date (YYYY-MM-DD):',
      validate: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) || 'Use YYYY-MM-DD format',
    },
    {
      type: 'list',
      name: 'status',
      message: 'Status:',
      choices: ['Upcoming', 'At Risk', 'Achieved', 'Missed'],
      default: 'Upcoming',
    },
    {
      type: 'input',
      name: 'description',
      message: 'Description (optional):',
    },
  ]);

  const spinner2 = ora('Creating milestone...').start();
  try {
    const page = await createPage(config.milestonesDbId, {
      Name: titleProp(answers.name),
      Project: relationProp(answers.projectId),
      'Target Date': dateProp(answers.targetDate),
      Status: selectProp(answers.status),
      Description: richTextProp(answers.description || ''),
    });
    spinner2.succeed(chalk.green(`Milestone "${answers.name}" created!`));
    console.log(chalk.dim(`  ID: ${page.id}`));
  } catch (err) {
    spinner2.fail(chalk.red('Failed to create milestone'));
    console.error(chalk.red(err.message));
    process.exit(1);
  }
}

/**
 * pm milestone status — show milestone health for all active projects
 */
export async function milestoneStatus() {
  const config = loadConfig();
  const spinner = ora('Fetching milestones...').start();

  try {
    const [milestones, projects] = await Promise.all([
      queryDatabase(
        config.milestonesDbId,
        {
          property: 'Status',
          select: { does_not_equal: 'Achieved' },
        },
        [{ property: 'Target Date', direction: 'ascending' }]
      ),
      queryDatabase(config.projectsDbId, {
        property: 'Status',
        select: { does_not_equal: 'Complete' },
      }),
    ]);
    spinner.stop();

    if (milestones.length === 0) {
      console.log(chalk.yellow('No open milestones found.'));
      return;
    }

    // Build project name lookup
    const projectNames = {};
    for (const p of projects) {
      projectNames[p.id] = getPropText(p, 'Name');
    }

    console.log(chalk.bold('\n  🏁 Milestone Health\n'));
    console.log(
      chalk.bold(
        '  ' +
          'Milestone'.padEnd(40) +
          'Project'.padEnd(30) +
          'Target Date'.padEnd(14) +
          'Status'
      )
    );
    console.log('  ' + '─'.repeat(95));

    const today = new Date().toISOString().slice(0, 10);

    for (const m of milestones) {
      const name = getPropText(m, 'Name') || '(untitled)';
      const status = getPropText(m, 'Status');
      const targetDate = getPropText(m, 'Target Date');
      const projectRelIds = m.properties['Project']?.relation?.map((r) => r.id) ?? [];
      const projectName = projectRelIds.map((id) => projectNames[id] || id).join(', ') || '—';

      // Flag overdue upcoming milestones
      let displayStatus = colorStatus(status);
      if (status === 'Upcoming' && targetDate && targetDate < today) {
        displayStatus = chalk.red('⚠ Overdue');
      }

      console.log(
        '  ' +
          name.padEnd(40).slice(0, 40) +
          projectName.padEnd(30).slice(0, 30) +
          (targetDate || '—').padEnd(14) +
          displayStatus
      );
    }
    console.log('');
  } catch (err) {
    spinner.fail(chalk.red('Failed to fetch milestones'));
    console.error(chalk.red(err.message));
    process.exit(1);
  }
}
