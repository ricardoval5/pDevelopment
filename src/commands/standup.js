import inquirer from 'inquirer';
import chalk from 'chalk';
import ora from 'ora';
import { format, subDays, parseISO } from 'date-fns';
import { loadConfig } from '../config.js';
import {
  queryDatabase,
  createPage,
  getPropText,
  titleProp,
  richTextProp,
  dateProp,
  relationProp,
} from '../notion/queries.js';

/**
 * pm standup — interactive daily standup entry wizard
 */
export async function standupEntry() {
  const config = loadConfig();
  const today = format(new Date(), 'yyyy-MM-dd');

  // Load team members and projects
  const spinner = ora('Loading team members and projects...').start();
  let teamMembers, projects;
  try {
    [teamMembers, projects] = await Promise.all([
      queryDatabase(config.teamMembersDbId, { property: 'Active', checkbox: { equals: true } }),
      queryDatabase(config.projectsDbId, { property: 'Status', select: { equals: 'Active' } }),
    ]);
    spinner.stop();
  } catch (err) {
    spinner.fail(chalk.red('Failed to load data'));
    console.error(chalk.red(err.message));
    process.exit(1);
  }

  if (teamMembers.length === 0) {
    console.log(chalk.yellow('No active team members found.'));
    console.log(chalk.dim('Add team members to your Team Members database first.'));
    return;
  }

  const memberChoices = teamMembers.map((m) => ({
    name: getPropText(m, 'Name'),
    value: m.id,
  }));

  const projectChoices = [
    { name: '— None —', value: null },
    ...projects.map((p) => ({ name: getPropText(p, 'Name'), value: p.id })),
  ];

  console.log(chalk.bold(`\n📋 Daily Standup — ${today}\n`));

  const answers = await inquirer.prompt([
    {
      type: 'list',
      name: 'memberId',
      message: 'Team member:',
      choices: memberChoices,
    },
    {
      type: 'list',
      name: 'projectId',
      message: 'Primary project:',
      choices: projectChoices,
    },
    {
      type: 'editor',
      name: 'yesterday',
      message: 'What did you do yesterday?',
    },
    {
      type: 'editor',
      name: 'today',
      message: 'What will you do today?',
    },
    {
      type: 'input',
      name: 'blockers',
      message: 'Any blockers? (or press Enter to skip):',
    },
  ]);

  const memberName = memberChoices.find((m) => m.value === answers.memberId)?.name || 'Unknown';
  const titleText = `${today} — ${memberName}`;

  const spinner2 = ora('Saving standup...').start();
  try {
    const properties = {
      Title: titleProp(titleText),
      Date: dateProp(today),
      'Team Member': relationProp(answers.memberId),
      Yesterday: richTextProp(answers.yesterday?.trim() || ''),
      Today: richTextProp(answers.today?.trim() || ''),
      Blockers: richTextProp(answers.blockers?.trim() || ''),
    };
    if (answers.projectId) {
      properties.Project = relationProp(answers.projectId);
    }

    await createPage(config.standupDbId, properties);
    spinner2.succeed(chalk.green('Standup saved!'));
  } catch (err) {
    spinner2.fail(chalk.red('Failed to save standup'));
    console.error(chalk.red(err.message));
    process.exit(1);
  }
}

/**
 * pm standup show --week — show this week's standups grouped by team member
 */
export async function standupShow() {
  const config = loadConfig();
  const spinner = ora('Fetching standup entries...').start();

  try {
    const weekAgo = format(subDays(new Date(), 7), 'yyyy-MM-dd');
    const today = format(new Date(), 'yyyy-MM-dd');

    const pages = await queryDatabase(
      config.standupDbId,
      {
        and: [
          { property: 'Date', date: { on_or_after: weekAgo } },
          { property: 'Date', date: { on_or_before: today } },
        ],
      },
      [{ property: 'Date', direction: 'descending' }]
    );
    spinner.stop();

    if (pages.length === 0) {
      console.log(chalk.yellow('No standup entries found for the past 7 days.'));
      console.log(chalk.dim('Run: pm standup'));
      return;
    }

    // Group by date
    const byDate = {};
    for (const p of pages) {
      const date = getPropText(p, 'Date');
      if (!byDate[date]) byDate[date] = [];
      byDate[date].push(p);
    }

    console.log(chalk.bold('\n📋 Standups — Last 7 Days\n'));

    for (const date of Object.keys(byDate).sort().reverse()) {
      console.log(chalk.bold.cyan(`  📅 ${date}`));
      console.log('  ' + '─'.repeat(60));

      for (const p of byDate[date]) {
        const title = getPropText(p, 'Title') || '—';
        const yesterday = getPropText(p, 'Yesterday');
        const today = getPropText(p, 'Today');
        const blockers = getPropText(p, 'Blockers');

        console.log('\n  ' + chalk.bold(title));
        if (yesterday) console.log(chalk.dim('  Yesterday: ') + yesterday.slice(0, 200));
        if (today) console.log(chalk.dim('  Today:     ') + today.slice(0, 200));
        if (blockers) console.log(chalk.red('  Blockers:  ') + blockers.slice(0, 200));
      }
      console.log('');
    }
  } catch (err) {
    spinner.fail(chalk.red('Failed to fetch standups'));
    console.error(chalk.red(err.message));
    process.exit(1);
  }
}
