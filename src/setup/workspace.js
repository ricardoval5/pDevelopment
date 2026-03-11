import { notion, PARENT_PAGE_ID } from '../notion/client.js';
import chalk from 'chalk';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Create a Notion database under the parent page.
 */
async function createDatabase(title, properties, icon) {
  const params = {
    parent: { type: 'page_id', page_id: PARENT_PAGE_ID },
    title: [{ type: 'text', text: { content: title } }],
    properties,
  };
  if (icon) params.icon = { type: 'emoji', emoji: icon };
  const db = await notion.databases.create(params);
  return db.id;
}

/**
 * Phase 1: Scaffold all 5 Notion databases.
 * Returns an object with all database IDs.
 */
export async function setupWorkspace(spinner) {
  if (!PARENT_PAGE_ID) {
    console.error(chalk.red('Error: NOTION_PARENT_PAGE_ID is not set in .env'));
    process.exit(1);
  }

  // ─── 1. Projects DB (no outgoing relations) ─────────────────────────────
  spinner.text = 'Creating Projects database...';
  const projectsDbId = await createDatabase(
    'Projects',
    {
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
    '🗂️'
  );
  await sleep(334);

  // ─── 2. Tasks DB (relation → Projects) ──────────────────────────────────
  spinner.text = 'Creating Tasks database...';
  const tasksDbId = await createDatabase(
    'Tasks',
    {
      'Task Name': { title: {} },
      Project: {
        relation: {
          database_id: projectsDbId,
          single_property: {},
        },
      },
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
    '✅'
  );
  await sleep(334);

  // ─── 3. Milestones DB (relation → Projects) ──────────────────────────────
  spinner.text = 'Creating Milestones database...';
  const milestonesDbId = await createDatabase(
    'Milestones',
    {
      Name: { title: {} },
      Project: {
        relation: {
          database_id: projectsDbId,
          single_property: {},
        },
      },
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
    '🏁'
  );
  await sleep(334);

  // ─── 4. Team Members DB (relation → Projects) ────────────────────────────
  spinner.text = 'Creating Team Members database...';
  const teamMembersDbId = await createDatabase(
    'Team Members',
    {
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
      Projects: {
        relation: {
          database_id: projectsDbId,
          single_property: {},
        },
      },
    },
    '👥'
  );
  await sleep(334);

  // ─── 5. Weekly Standup DB (relation → Team Members + Projects) ───────────
  spinner.text = 'Creating Weekly Standup database...';
  const standupDbId = await createDatabase(
    'Weekly Standup',
    {
      Title: { title: {} },
      Date: { date: {} },
      'Team Member': {
        relation: {
          database_id: teamMembersDbId,
          single_property: {},
        },
      },
      Yesterday: { rich_text: {} },
      Today: { rich_text: {} },
      Blockers: { rich_text: {} },
      Project: {
        relation: {
          database_id: projectsDbId,
          single_property: {},
        },
      },
    },
    '📋'
  );
  await sleep(334);

  return {
    projectsDbId,
    tasksDbId,
    milestonesDbId,
    teamMembersDbId,
    standupDbId,
  };
}
