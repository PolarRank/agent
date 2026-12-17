'use strict';

const { BASE_URL, unwrap } = require('../lib');

module.exports = {
  key: 'site',
  noun: 'Site',
  display: { label: 'List Sites', description: 'Lists the sites in your Polar Rank workspace (powers the Site dropdown).', hidden: true },
  operation: {
    perform: async (z) => unwrap(await z.request({ url: `${BASE_URL}/sites` })).sites || [],
    sample: { id: '9b2e4d6f-1a3c-4e5b-8d7f-0c2a4e6b8d10', name: 'Acme Agency', url: 'https://acme.example', language: 'en' },
  },
};
