/** Web search and page reading through Keenable. Every result is fenced as untrusted. */

import { readPage, searchWeb } from '@hikiuke/integrations/keenable';
import { tool } from 'ai';
import { z } from 'zod';
import type { RunContext } from '../context.ts';
import { noteCall, noteResult, seeUntrusted } from './steps.ts';

export function webTools(ctx: RunContext) {
  return {
    web_search: tool({
      description: 'Search the web. Returns numbered sources with their text, to cite as [n].',
      inputSchema: z.object({
        query: z.string().min(2).describe('What to search for, in plain words.'),
      }),
      execute: async ({ query }) => {
        await noteCall(ctx, 'web_search', `Searching the web for "${query}"`, { query });
        const result = await searchWeb(query);
        await noteResult(ctx, 'web_search', `Found ${result.sources.length} sources (Keenable)`, {
          sources: result.sources,
        });
        if (result.sources.length === 0) return 'No results.';
        return seeUntrusted(ctx, `web search results for "${query}"`, result.context);
      },
    }),
    read_page: tool({
      description: 'Read one web page as text.',
      inputSchema: z.object({ url: z.url().describe('The full https:// address.') }),
      execute: async ({ url }) => {
        await noteCall(ctx, 'read_page', `Reading ${url}`, { url });
        const page = await readPage(url);
        if (page.error) {
          await noteResult(ctx, 'read_page', `Couldn't read ${url}: ${page.error}`);
          return `Could not read the page: ${page.error}`;
        }
        await noteResult(ctx, 'read_page', `Read "${page.title}"`, {
          url: page.url,
          title: page.title,
        });
        return seeUntrusted(ctx, `web page ${page.url}`, `# ${page.title}\n\n${page.content}`);
      },
    }),
  };
}
