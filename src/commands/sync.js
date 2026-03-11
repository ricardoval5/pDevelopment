import chalk from 'chalk';
import ora from 'ora';
import { notion } from '../notion/client.js';
import { loadConfig } from '../config.js';
import { getDatabase } from '../notion/queries.js';

/**
 * Expected schema definitions for each database.
 * Key = property name, value = Notion property type object for updates.
 */
function getExpectedSchemas(config) {
  return {
    Projects: {
      dbId: config.projectsDbId,
      properties: {
        Name: { title: {} },
        Status: {
          select: {
            options: [
              { name: 'Planning', color: 'blue' },
              { name: 'Active', color: 'green' },
              { name: 'On Hold', color: 'yellow' },
              { name: 'Complete', color: 'gray' },
            ],
          },
        },
        Owner: { people: {} },
        'Due Date': { date: {} },
        Priority: {
          select: {
            options: [
              { name: 'P0', color: 'red' },
              { name: 'P1', color: 'orange' },
              { name: 'P2', color: 'yellow' },
              { name: 'P3', color: 'blue' },
            ],
          },
        },
        Description: { rich_text: {} },
        Tags: { multi_select: { options: [] } },
        Progress: { number: { format: 'number' } },
      },
    },
    Tasks: {
      dbId: config.tasksDbId,
      properties: {
        'Task Name': { title: {} },
        Project: { relation: { database_id: config.projectsDbId, single_property: {} } },
        Assignee: { people: {} },
        Status: {
          select: {
            options: [
              { name: 'Backlog', color: 'gray' },
              { name: 'In Progress', color: 'blue' },
              { name: 'In Review', color: 'yellow' },
              { name: 'Done', color: 'green' },
              { name: 'Blocked', color: 'red' },
            ],
          },
        },
        'Due Date': { date: {} },
        Priority: {
          select: {
            options: [
              { name: 'P0', color: 'red' },
              { name: 'P1', color: 'orange' },
              { name: 'P2', color: 'yellow' },
              { name: 'P3', color: 'blue' },
            ],
          },
        },
        Effort: {
          select: {
            options: [
              { name: 'XS', color: 'green' },
              { name: 'S', color: 'blue' },
              { name: 'M', color: 'yellow' },
              { name: 'L', color: 'orange' },
              { name: 'XL', color: 'red' },
            ],
          },
        },
        Notes: { rich_text: {} },
        Created: { created_time: {} },
      },
    },
    Milestones: {
      dbId: config.milestonesDbId,
      properties: {
        Name: { title: {} },
        Project: { relation: { database_id: config.projectsDbId, single_property: {} } },
        'Target Date': { date: {} },
        Status: {
          select: {
            options: [
              { name: 'Upcoming', color: 'blue' },
              { name: 'At Risk', color: 'yellow' },
              { name: 'Achieved', color: 'green' },
              { name: 'Missed', color: 'red' },
            ],
          },
        },
        Description: { rich_text: {} },
      },
    },
    'Team Members': {
      dbId: config.teamMembersDbId,
      properties: {
        Name: { title: {} },
        Role: {
          select: {
            options: [
              { name: 'Engineer', color: 'blue' },
              { name: 'Designer', color: 'purple' },
              { name: 'Product Manager', color: 'green' },
              { name: 'QA', color: 'yellow' },
              { name: 'Lead', color: 'orange' },
              { name: 'Other', color: 'gray' },
            ],
          },
        },
        Email: { email: {} },
        Active: { checkbox: {} },
        Projects: { relation: { database_id: config.projectsDbId, single_property: {} } },
      },
    },
    'Weekly Standup': {
      dbId: config.standupDbId,
      properties: {
        Title: { title: {} },
        Date: { date: {} },
        'Team Member': { relation: { database_id: config.teamMembersDbId, single_property: {} } },
        Yesterday: { rich_text: {} },
        Today: { rich_text: {} },
        Blockers: { rich_text: {} },
        Project: { relation: { database_id: config.projectsDbId, single_property: {} } },
      },
    },
  };
}

// Property types that cannot be added after DB creation
const NON_ADDABLE_TYPES = new Set(['title', 'created_time', 'formula', 'rollup']);

/**
 * pm sync — validate DB schema and fix any missing properties
 */
export async function sync() {
  const config = loadConfig();
  const schemas = getExpectedSchemas(config);

  console.log(chalk.bold('\n🔄 Syncing Notion databases...\n'));

  let totalFixed = 0;
  let totalOk = 0;

  for (const [dbName, { dbId, properties }] of Object.entries(schemas)) {
    const spinner = ora(`Checking ${dbName}...`).start();

    try {
      const db = await getDatabase(dbId);
      const existingProps = Object.keys(db.properties);
      const existingPropNames = new Set(existingProps);

      const missingProps = {};
      for (const [propName, propDef] of Object.entries(properties)) {
        if (!existingPropNames.has(propName)) {
          // Check if this property type can be added
          const propType = Object.keys(propDef)[0];
          if (!NON_ADDABLE_TYPES.has(propType)) {
            missingProps[propName] = propDef;
          } else {
            spinner.warn(
              chalk.yellow(`${dbName}: "${propName}" is missing but cannot be added via API (type: ${propType})`)
            );
          }
        }
      }

      if (Object.keys(missingProps).length === 0) {
        spinner.succeed(chalk.green(`${dbName}: ✓ Schema OK`));
        totalOk++;
        continue;
      }

      // Add missing properties
      spinner.text = `${dbName}: Adding ${Object.keys(missingProps).length} missing properties...`;
      await notion.databases.update({
        database_id: dbId,
        properties: missingProps,
      });

      spinner.succeed(
        chalk.green(`${dbName}: Fixed — added: `) +
          chalk.cyan(Object.keys(missingProps).join(', '))
      );
      totalFixed++;
    } catch (err) {
      spinner.fail(chalk.red(`${dbName}: Error — ${err.message}`));
    }
  }

  console.log('');
  console.log(
    `  Results: ${chalk.green(totalOk + ' database(s) OK')}, ${
      totalFixed > 0 ? chalk.yellow(totalFixed + ' fixed') : chalk.green('0 needed fixing')
    }`
  );
  console.log('');
}
