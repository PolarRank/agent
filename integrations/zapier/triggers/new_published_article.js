'use strict';

const { BASE_URL, unwrap, sampleArticle, siteField } = require('../lib');

module.exports = {
  key: 'new_published_article',
  noun: 'Article',
  display: {
    label: 'New Published Article',
    description: 'Triggers when Polar Rank publishes a new article for a site.',
  },
  operation: {
    inputFields: [siteField],
    // Zapier dedupes on `id`; the API returns newest first.
    perform: async (z, bundle) => {
      const data = unwrap(
        await z.request({
          url: `${BASE_URL}/sites/${encodeURIComponent(bundle.inputData.site_id)}/articles`,
          params: { status: 'published' },
        }),
      );
      return (data.articles || []).filter((a) => a.published_at);
    },
    sample: sampleArticle,
    outputFields: [
      { key: 'id', label: 'Article ID' },
      { key: 'title', label: 'Title' },
      { key: 'slug', label: 'Slug' },
      { key: 'keyword', label: 'Keyword' },
      { key: 'status', label: 'Status' },
      { key: 'meta_description', label: 'Meta Description' },
      { key: 'cover_image_url', label: 'Cover Image URL' },
      { key: 'published_at', label: 'Published At', type: 'datetime' },
      { key: 'word_count', label: 'Word Count', type: 'integer' },
    ],
  },
};
