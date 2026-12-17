'use strict';

const { BASE_URL, unwrap, siteField } = require('../lib');

module.exports = {
  key: 'generate_article',
  noun: 'Article',
  display: {
    label: 'Generate Article',
    description: "Polar Rank's agents research, write and fact-check an article for a keyword. Uses one article of your monthly quota.",
  },
  operation: {
    inputFields: [
      siteField,
      { key: 'keyword', label: 'Keyword', required: true, helpText: 'Keyword or buyer question to write about, e.g. "best crm for small agencies".' },
    ],
    perform: async (z, bundle) =>
      unwrap(
        await z.request({
          method: 'POST',
          url: `${BASE_URL}/sites/${encodeURIComponent(bundle.inputData.site_id)}/articles/generate`,
          body: { keyword: bundle.inputData.keyword },
        }),
      ),
    sample: { article_id: '3f1c2a8e-7b5d-4c1e-9a2f-6d8e0b4c7a11', status: 'queued' },
    outputFields: [
      { key: 'article_id', label: 'Article ID' },
      { key: 'status', label: 'Status' },
    ],
  },
};
