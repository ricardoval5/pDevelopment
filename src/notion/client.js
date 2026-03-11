import 'dotenv/config';
import { Client } from '@notionhq/client';
import chalk from 'chalk';

function getClient() {
  if (!process.env.NOTION_API_KEY) {
    console.error(chalk.red('Error: NOTION_API_KEY is not set.'));
    console.error(chalk.yellow('Copy .env.example to .env and add your Notion integration token.'));
    console.error(chalk.yellow('Get a token at: https://www.notion.so/my-integrations'));
    process.exit(1);
  }
  return new Client({ auth: process.env.NOTION_API_KEY });
}

// Lazy client — instantiated on first use
let _notion;
export const notion = new Proxy({}, {
  get(_, prop) {
    if (!_notion) _notion = getClient();
    return _notion[prop];
  },
});

export const PARENT_PAGE_ID = process.env.NOTION_PARENT_PAGE_ID;
