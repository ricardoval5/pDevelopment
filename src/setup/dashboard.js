import { notion, PARENT_PAGE_ID } from '../notion/client.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Phase 2: Create the "📊 Project Hub" dashboard page.
 * Returns the created page ID.
 */
export async function setupDashboard(config, spinner) {
  spinner.text = 'Creating Project Hub page...';

  // Create the hub page
  const page = await notion.pages.create({
    parent: { type: 'page_id', page_id: PARENT_PAGE_ID },
    icon: { type: 'emoji', emoji: '📊' },
    properties: {
      title: [{ type: 'text', text: { content: '📊 Project Hub' } }],
    },
  });

  const hubPageId = page.id;
  await sleep(334);

  // Build content blocks
  const blocks = [
    // ── Header ──────────────────────────────────────────────────────────────
    {
      type: 'heading_1',
      heading_1: { rich_text: [{ type: 'text', text: { content: '📊 Project Hub' } }] },
    },
    {
      type: 'paragraph',
      paragraph: {
        rich_text: [
          {
            type: 'text',
            text: { content: 'Central command for all your projects, tasks, milestones, and team activity.' },
          },
        ],
      },
    },
    { type: 'divider', divider: {} },

    // ── Quick Stats ──────────────────────────────────────────────────────────
    {
      type: 'heading_2',
      heading_2: { rich_text: [{ type: 'text', text: { content: '📈 Quick Stats' } }] },
    },
    {
      type: 'callout',
      callout: {
        icon: { type: 'emoji', emoji: '💡' },
        rich_text: [
          {
            type: 'text',
            text: {
              content:
                'To add live stats, open each database in Notion and create rollup/formula properties. ' +
                'Suggested metrics: Active Projects count, Overdue Tasks (filter by Due Date < today), Tasks per Status.',
            },
          },
        ],
      },
    },
    { type: 'divider', divider: {} },

    // ── This Week ────────────────────────────────────────────────────────────
    {
      type: 'heading_2',
      heading_2: { rich_text: [{ type: 'text', text: { content: '📅 This Week' } }] },
    },
    {
      type: 'callout',
      callout: {
        icon: { type: 'emoji', emoji: '📌' },
        rich_text: [
          {
            type: 'text',
            text: {
              content:
                'Filter the Tasks view below by "Due Date is within the next 7 days" to see your weekly workload.',
            },
          },
        ],
      },
    },
    { type: 'divider', divider: {} },

    // ── Projects View ────────────────────────────────────────────────────────
    {
      type: 'heading_2',
      heading_2: { rich_text: [{ type: 'text', text: { content: '🗂️ Projects' } }] },
    },
    {
      type: 'child_database',
      child_database: { title: 'Projects (linked)' },
    },
    { type: 'divider', divider: {} },

    // ── Tasks View ───────────────────────────────────────────────────────────
    {
      type: 'heading_2',
      heading_2: { rich_text: [{ type: 'text', text: { content: '✅ Tasks' } }] },
    },
    {
      type: 'callout',
      callout: {
        icon: { type: 'emoji', emoji: '🗃️' },
        rich_text: [
          {
            type: 'text',
            text: {
              content:
                'Open Notion to add a linked view of the Tasks database with a Board view grouped by Status.',
            },
          },
        ],
      },
    },
    { type: 'divider', divider: {} },

    // ── Milestones View ──────────────────────────────────────────────────────
    {
      type: 'heading_2',
      heading_2: { rich_text: [{ type: 'text', text: { content: '🏁 Milestones' } }] },
    },
    {
      type: 'callout',
      callout: {
        icon: { type: 'emoji', emoji: '🗃️' },
        rich_text: [
          {
            type: 'text',
            text: {
              content:
                'Open Notion to add a linked view of the Milestones database with a Calendar view by Target Date.',
            },
          },
        ],
      },
    },
    { type: 'divider', divider: {} },

    // ── Team Members View ────────────────────────────────────────────────────
    {
      type: 'heading_2',
      heading_2: { rich_text: [{ type: 'text', text: { content: '👥 Team' } }] },
    },
    {
      type: 'callout',
      callout: {
        icon: { type: 'emoji', emoji: '🗃️' },
        rich_text: [
          {
            type: 'text',
            text: { content: 'Open Notion to add a linked view of the Team Members database.' },
          },
        ],
      },
    },
    { type: 'divider', divider: {} },

    // ── Standup View ─────────────────────────────────────────────────────────
    {
      type: 'heading_2',
      heading_2: { rich_text: [{ type: 'text', text: { content: '📋 Weekly Standups' } }] },
    },
    {
      type: 'callout',
      callout: {
        icon: { type: 'emoji', emoji: '🗃️' },
        rich_text: [
          {
            type: 'text',
            text: { content: 'Open Notion to add a linked view of the Weekly Standup database.' },
          },
        ],
      },
    },
    { type: 'divider', divider: {} },

    // ── Setup note ───────────────────────────────────────────────────────────
    {
      type: 'callout',
      callout: {
        icon: { type: 'emoji', emoji: '🚀' },
        rich_text: [
          {
            type: 'text',
            text: {
              content:
                'Tip: The Notion API cannot create Board, Calendar, or Gallery views automatically. ' +
                'Open each section above in Notion and use "+ Add a view" to add your preferred view types.',
            },
          },
        ],
      },
    },
  ];

  // Append all blocks (Notion allows max 100 blocks per request)
  spinner.text = 'Adding content to Project Hub...';
  const CHUNK_SIZE = 100;
  for (let i = 0; i < blocks.length; i += CHUNK_SIZE) {
    await notion.blocks.children.append({
      block_id: hubPageId,
      children: blocks.slice(i, i + CHUNK_SIZE),
    });
    if (i + CHUNK_SIZE < blocks.length) await sleep(334);
  }

  return hubPageId;
}
