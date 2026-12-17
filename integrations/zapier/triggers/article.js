'use strict';

const { BASE_URL, unwrap, sampleArticle } = require('../lib');

// Powers the Article dropdown: recent articles across every site in the workspace, newest first.
module.exports = {
  key: 'article',
  noun: 'Article',
  display: { label: 'List Articles', description: 'Lists recent articles across your sites (powers the Article dropdown).', hidden: true },
  operation: {
    perform: async (z) => {
      const sites = unwrap(await z.request({ url: `${BASE_URL}/sites` })).sites || [];
      const lists = await Promise.all(
        sites.map(async (site) => {
          const articles = unwrap(await z.request({ url: `${BASE_URL}/sites/${encodeURIComponent(site.id)}/articles` })).articles || [];
          return articles.map((a) => ({ ...a, title: `${a.title || a.keyword || a.id} (${a.status}, ${site.name})` }));
        }),
      );
      return lists
        .flat()
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
        .slice(0, 200);
    },
    sample: sampleArticle,
  },
};
