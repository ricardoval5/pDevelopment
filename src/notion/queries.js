import { notion } from './client.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Query a database with automatic pagination.
 * @param {string} dbId
 * @param {object} [filter]
 * @param {Array}  [sorts]
 * @returns {Promise<Array>} All pages matching the query
 */
export async function queryDatabase(dbId, filter, sorts) {
  const results = [];
  let cursor;

  do {
    const params = { database_id: dbId };
    if (filter) params.filter = filter;
    if (sorts) params.sorts = sorts;
    if (cursor) params.start_cursor = cursor;

    const response = await notion.databases.query(params);
    results.push(...response.results);
    cursor = response.has_more ? response.next_cursor : null;

    if (cursor) await sleep(334);
  } while (cursor);

  return results;
}

/**
 * Create a new page in a database.
 * @param {string} dbId
 * @param {object} properties
 * @param {Array}  [children] Block children
 */
export async function createPage(dbId, properties, children) {
  const params = {
    parent: { database_id: dbId },
    properties,
  };
  if (children) params.children = children;
  return notion.pages.create(params);
}

/**
 * Update an existing page's properties.
 * @param {string} pageId
 * @param {object} properties
 */
export async function updatePage(pageId, properties) {
  return notion.pages.update({ page_id: pageId, properties });
}

/**
 * Fetch a single page by its ID.
 * @param {string} pageId
 */
export async function getPage(pageId) {
  return notion.pages.retrieve({ page_id: pageId });
}

/**
 * Fetch a database schema.
 * @param {string} dbId
 */
export async function getDatabase(dbId) {
  return notion.databases.retrieve({ database_id: dbId });
}

/**
 * Append blocks to a page or block.
 * @param {string} blockId
 * @param {Array} children
 */
export async function appendBlocks(blockId, children) {
  return notion.blocks.children.append({ block_id: blockId, children });
}

/**
 * Extract a plain-text value from a Notion property.
 * @param {object} page  The full Notion page object
 * @param {string} name  Property name
 * @returns {string}
 */
export function getPropText(page, name) {
  const prop = page.properties[name];
  if (!prop) return '';
  switch (prop.type) {
    case 'title':
      return prop.title.map((t) => t.plain_text).join('');
    case 'rich_text':
      return prop.rich_text.map((t) => t.plain_text).join('');
    case 'select':
      return prop.select?.name ?? '';
    case 'multi_select':
      return prop.multi_select.map((s) => s.name).join(', ');
    case 'number':
      return prop.number !== null ? String(prop.number) : '';
    case 'date':
      return prop.date?.start ?? '';
    case 'checkbox':
      return prop.checkbox ? 'Yes' : 'No';
    case 'email':
      return prop.email ?? '';
    case 'people':
      return prop.people.map((p) => p.name ?? p.id).join(', ');
    case 'created_time':
      return prop.created_time ?? '';
    case 'relation':
      return prop.relation.map((r) => r.id).join(', ');
    default:
      return '';
  }
}

/**
 * Build a title property value for page creation/update.
 */
export function titleProp(text) {
  return { title: [{ text: { content: text } }] };
}

/**
 * Build a rich_text property value.
 */
export function richTextProp(text) {
  return { rich_text: [{ text: { content: text || '' } }] };
}

/**
 * Build a select property value.
 */
export function selectProp(name) {
  return { select: name ? { name } : null };
}

/**
 * Build a date property value.
 */
export function dateProp(dateStr) {
  return { date: dateStr ? { start: dateStr } : null };
}

/**
 * Build a number property value.
 */
export function numberProp(num) {
  return { number: num !== undefined && num !== '' ? Number(num) : null };
}

/**
 * Build a relation property value from page IDs.
 */
export function relationProp(ids) {
  return { relation: (Array.isArray(ids) ? ids : [ids]).filter(Boolean).map((id) => ({ id })) };
}

/**
 * Build a checkbox property value.
 */
export function checkboxProp(val) {
  return { checkbox: Boolean(val) };
}
