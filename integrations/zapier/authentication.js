'use strict';

const { BASE_URL, unwrap } = require('./lib');

module.exports = {
  type: 'custom',
  fields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
      helpText: 'Create an API key (starts with `rp_live_`) at [polarrank.ai/app/settings](https://polarrank.ai/app/settings). Use a key with full access to publish articles.',
    },
  ],
  test: async (z) => unwrap(await z.request({ url: `${BASE_URL}/whoami` })),
  connectionLabel: '{{workspace.name}}',
};
