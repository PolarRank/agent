'use strict';

const BASE_URL = 'https://polarrank.ai/api/v1';

// Every Polar Rank response is { ok: true, data } or { ok: false, error }.
const unwrap = (response) => response.data.data;

const sampleArticle = {
  id: '3f1c2a8e-7b5d-4c1e-9a2f-6d8e0b4c7a11',
  site_id: '9b2e4d6f-1a3c-4e5b-8d7f-0c2a4e6b8d10',
  keyword: 'best crm for small agencies',
  title: 'The Best CRM for Small Agencies in 2026',
  slug: 'best-crm-for-small-agencies',
  status: 'published',
  meta_title: 'The Best CRM for Small Agencies in 2026',
  meta_description: 'We compared 9 CRMs on price, setup time and client reporting.',
  cover_image_url: 'https://polarrank.ai/og.png',
  published_at: '2026-12-01T09:00:00.000Z',
  created_at: '2026-11-30T14:12:00.000Z',
  word_count: 1840,
  tags: ['crm', 'agencies'],
};

const siteField = {
  key: 'site_id',
  label: 'Site',
  required: true,
  dynamic: 'site.id.name',
  helpText: 'The website in your Polar Rank workspace.',
};

const articleField = {
  key: 'article_id',
  label: 'Article ID',
  required: true,
  dynamic: 'article.id.title',
  helpText: 'Pick an article, or map an Article ID from the New Published Article trigger or the Generate Article action.',
};

module.exports = { BASE_URL, unwrap, sampleArticle, siteField, articleField };
