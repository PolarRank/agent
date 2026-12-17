'use strict';

const { BASE_URL, unwrap, siteField } = require('../lib');

module.exports = {
  key: 'add_keywords',
  noun: 'Keywords',
  display: { label: 'Add Keywords', description: "Adds keywords to a site's content plan." },
  operation: {
    inputFields: [siteField, { key: 'keywords', label: 'Keywords', required: true, list: true, helpText: 'One keyword per line (up to 200).' }],
    perform: async (z, bundle) => {
      const keywords = [].concat(bundle.inputData.keywords || []).map((k) => String(k).trim()).filter(Boolean);
      if (!keywords.length) throw new z.errors.Error('Give at least one keyword.', 'InvalidData', 400);
      const data = unwrap(
        await z.request({
          method: 'POST',
          url: `${BASE_URL}/sites/${encodeURIComponent(bundle.inputData.site_id)}/keywords`,
          body: { keywords },
        }),
      );
      return { site_id: bundle.inputData.site_id, added: keywords.length, ...data };
    },
    sample: { site_id: '9b2e4d6f-1a3c-4e5b-8d7f-0c2a4e6b8d10', added: 2 },
  },
};
