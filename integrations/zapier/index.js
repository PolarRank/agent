'use strict';

const authentication = require('./authentication');
const { befores, afters } = require('./middleware');
const site = require('./triggers/site');
const article = require('./triggers/article');
const newPublishedArticle = require('./triggers/new_published_article');
const generateArticle = require('./creates/generate_article');
const addKeywords = require('./creates/add_keywords');
const addKnowledge = require('./creates/add_knowledge');
const approveArticle = require('./creates/approve_article');
const publishArticle = require('./creates/publish_article');
const findArticle = require('./searches/find_article');

const byKey = (...items) => Object.fromEntries(items.map((i) => [i.key, i]));

module.exports = {
  version: require('./package.json').version,
  platformVersion: require('zapier-platform-core').version,
  flags: { cleanInputData: false },
  authentication,
  beforeRequest: befores,
  afterResponse: afters,
  triggers: byKey(site, article, newPublishedArticle),
  creates: byKey(generateArticle, addKeywords, addKnowledge, approveArticle, publishArticle),
  searches: byKey(findArticle),
};
