'use strict';

const { BASE_URL, unwrap, sampleArticle, articleField } = require('../lib');
const { throwApiError } = require('../middleware');

module.exports = {
  key: 'find_article',
  noun: 'Article',
  display: { label: 'Find Article', description: 'Finds an article by ID, with its status and where it was published.' },
  operation: {
    inputFields: [
      articleField,
      { key: 'include_content', label: 'Include Content', type: 'boolean', default: 'false', helpText: 'Also return the article body as Markdown and HTML.' },
    ],
    perform: async (z, bundle) => {
      const response = await z.request({
        url: `${BASE_URL}/articles/${encodeURIComponent(bundle.inputData.article_id)}`,
        params: bundle.inputData.include_content === true || bundle.inputData.include_content === 'true' ? { include_content: 'true' } : {},
        skipThrowForStatus: true,
      });
      if (response.status === 404) return [];
      throwApiError(response, z);
      const data = unwrap(response);
      return [{ ...data.article, publications: data.publications || [] }];
    },
    sample: { ...sampleArticle, publications: [{ integration: 'WordPress', kind: 'wordpress', status: 'published', url: 'https://acme.example/blog/best-crm-for-small-agencies' }] },
  },
};
