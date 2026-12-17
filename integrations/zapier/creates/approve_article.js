'use strict';

const { BASE_URL, unwrap, articleField } = require('../lib');

module.exports = {
  key: 'approve_article',
  noun: 'Article',
  display: { label: 'Approve Article', description: 'Approves an article so it publishes on its scheduled day.' },
  operation: {
    inputFields: [articleField],
    perform: async (z, bundle) => ({
      id: bundle.inputData.article_id,
      ...unwrap(await z.request({ method: 'POST', url: `${BASE_URL}/articles/${encodeURIComponent(bundle.inputData.article_id)}/approve` })),
    }),
    sample: { id: '3f1c2a8e-7b5d-4c1e-9a2f-6d8e0b4c7a11', ok: true },
  },
};
