/**
 * Research (PLAN S05): real papers from arXiv and OpenAlex with real links, so a research answer
 * cites things that exist. Abstracts are other people's text, screened and fenced like a page.
 */

import { searchPapers } from '@hikiuke/integrations/papers';
import { tool } from 'ai';
import { z } from 'zod';
import type { RunContext } from '../context.ts';
import { noteCall, noteResult, seeUntrusted } from './steps.ts';

const MAX_PAPERS = 8;

export function paperTools(ctx: RunContext) {
  return {
    papers_search: tool({
      description:
        'Search scholarly papers (arXiv preprints and OpenAlex published work). Returns title, authors, date, venue, link, PDF link and abstract. Use it for any research question; cite the links it returns. Pass `since` (YYYY-MM-DD) to get only newer papers.',
      inputSchema: z.object({
        query: z
          .string()
          .min(3)
          .describe('The topic in a few words, e.g. "prompt injection defences agents".'),
        since: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        max: z.number().int().min(1).max(MAX_PAPERS).default(5),
      }),
      execute: async ({ query, since, max }) => {
        await noteCall(
          ctx,
          'papers_search',
          `Searching papers: "${query}"${since ? ` since ${since}` : ''}`,
          {
            query,
            since,
          },
        );
        const { papers, checked, failed } = await searchPapers(query, { max, since });
        await noteResult(
          ctx,
          'papers_search',
          `Found ${papers.length} paper${papers.length === 1 ? '' : 's'} (${checked.join(' and ') || 'no source answered'}${failed.length ? `; couldn't check ${failed.join(', ')}` : ''})`,
          { sources: papers.map((p) => ({ title: p.title, url: p.url })) },
        );
        if (papers.length === 0) {
          return `No papers found.${failed.length ? ` ${failed.join(' and ')} could not be checked, so say so.` : ''}`;
        }
        const text = papers
          .map(
            (p, i) =>
              `${i + 1}. ${p.title} (${p.published}; ${p.venue ?? p.source}; ${p.authors.slice(0, 4).join(', ')}${p.authors.length > 4 ? ' et al.' : ''})\n   Link: ${p.url}${p.pdf ? `\n   PDF: ${p.pdf}` : ''}\n   Abstract: ${p.abstract || '(no abstract available)'}`,
          )
          .join('\n\n');
        const coverage = failed.length
          ? `\n\n(Couldn't check ${failed.join(' and ')} this time.)`
          : '';
        return `${await seeUntrusted(ctx, 'paper abstracts', text)}${coverage}`;
      },
    }),
  };
}
