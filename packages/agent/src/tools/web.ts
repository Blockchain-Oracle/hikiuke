/**
 * Web search and page reading through Keenable. Every result is fenced as untrusted. A page's raw
 * markup is fetched alongside, so text the reader drops (comments, hidden elements, attributes,
 * encoded strings) is screened too.
 */

import { readPage, searchWeb } from '@hikiuke/integrations/keenable';
import { hiddenPageText } from '@hikiuke/integrations/page-markup';
import { fetchPublicHtml } from '@hikiuke/integrations/public-page';
import { tool } from 'ai';
import { z } from 'zod';
import type { RunContext } from '../context.ts';
import { noteFoundSites, refuseSite } from './site-guard.ts';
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
        noteFoundSites(
          ctx,
          result.sources.map((source) => source.url),
        );
        return seeUntrusted(ctx, `web search results for "${query}"`, result.context);
      },
    }),
    read_page: tool({
      description: 'Read one web page as text.',
      inputSchema: z.object({ url: z.url().describe('The full https:// address.') }),
      execute: async ({ url }) => {
        const refusal = refuseSite(ctx, url);
        if (refusal) return refusal;
        await noteCall(ctx, 'read_page', `Reading ${url}`, { url });
        const [page, markup] = await Promise.all([readPage(url), fetchPublicHtml(url, ctx.signal)]);
        if (page.error) {
          // The reader's error can echo the site, so the model gets a fixed message, not its text.
          await noteResult(ctx, 'read_page', `Couldn't read ${url}: ${page.error}`);
          return 'Could not read that page. Try another source.';
        }
        const visible = `# ${page.title}\n\n${page.content}`;
        const hidden = markup ? hiddenPageText(markup, visible) : null;
        await noteResult(ctx, 'read_page', `Read "${page.title}"`, {
          url: page.url,
          title: page.title,
          markupChecked: markup !== null,
        });
        return seeUntrusted(ctx, `web page ${page.url}`, visible, hidden);
      },
    }),
  };
}
