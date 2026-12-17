'use strict';

const { BASE_URL, unwrap, siteField } = require('../lib');

module.exports = {
  key: 'add_knowledge',
  noun: 'Knowledge',
  display: {
    label: 'Add Knowledge',
    description: 'Saves a link (page, PDF, YouTube video, podcast) or pasted text. Polar Rank extracts facts its writer uses and never contradicts.',
  },
  operation: {
    inputFields: [
      siteField,
      { key: 'url', label: 'URL', helpText: 'A page, PDF, YouTube video or podcast. Fill in URL or Text.' },
      { key: 'text', label: 'Text', type: 'text', helpText: 'Pasted text, up to 60,000 characters. Fill in URL or Text.' },
      { key: 'title', label: 'Title' },
    ],
    perform: async (z, bundle) => {
      const { site_id, url, text, title } = bundle.inputData;
      if (!url === !text) throw new z.errors.Error('Fill in exactly one of URL or Text.', 'InvalidData', 400);
      const body = url ? { url } : { text };
      if (title) body.title = title;
      return unwrap(await z.request({ method: 'POST', url: `${BASE_URL}/sites/${encodeURIComponent(site_id)}/knowledge`, body }));
    },
    sample: { knowledge_id: '5a7c9e1b-3d5f-4a6c-8e0b-2d4f6a8c0e12', message: 'Saved. Facts are being extracted.' },
  },
};
