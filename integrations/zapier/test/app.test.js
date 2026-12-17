'use strict';

const nock = require('nock');
const zapier = require('zapier-platform-core');
const App = require('../index');

const appTester = zapier.createAppTester(App);
const api = () => nock('https://polarrank.ai/api/v1').matchHeader('authorization', 'Bearer rp_live_test');
const authData = { apiKey: 'rp_live_test' };

afterEach(() => nock.cleanAll());

describe('authentication', () => {
  it('returns the workspace for the connection label', async () => {
    api().get('/whoami').reply(200, { ok: true, data: { workspace: { id: 'w1', name: 'Acme' }, articles_left: 3 } });
    const result = await appTester(App.authentication.test, { authData });
    expect(result.workspace.name).toBe('Acme');
    expect(App.authentication.connectionLabel).toBe('{{workspace.name}}');
  });

  it('surfaces the API error for a bad key', async () => {
    nock('https://polarrank.ai/api/v1').get('/whoami').reply(401, { ok: false, error: 'This API key is invalid or revoked.' });
    await expect(appTester(App.authentication.test, { authData: { apiKey: 'rp_live_bad' } })).rejects.toThrow('This API key is invalid or revoked.');
  });
});

describe('triggers', () => {
  it('lists sites for the dropdown', async () => {
    api().get('/sites').reply(200, { ok: true, data: { sites: [{ id: 's1', name: 'Acme', url: 'https://acme.example' }] } });
    const sites = await appTester(App.triggers.site.operation.perform, { authData });
    expect(sites).toEqual([{ id: 's1', name: 'Acme', url: 'https://acme.example' }]);
  });

  it('returns published articles for a site', async () => {
    api()
      .get('/sites/s1/articles')
      .query({ status: 'published' })
      .reply(200, { ok: true, data: { articles: [{ id: 'a2', published_at: '2026-12-02' }, { id: 'a1', published_at: '2026-12-01' }] } });
    const items = await appTester(App.triggers.new_published_article.operation.perform, { authData, inputData: { site_id: 's1' } });
    expect(items.map((a) => a.id)).toEqual(['a2', 'a1']);
  });
});

describe('creates', () => {
  it('generates an article', async () => {
    api().post('/sites/s1/articles/generate', { keyword: 'best crm' }).reply(200, { ok: true, data: { article_id: 'a1', status: 'queued' } });
    const result = await appTester(App.creates.generate_article.operation.perform, { authData, inputData: { site_id: 's1', keyword: 'best crm' } });
    expect(result).toEqual({ article_id: 'a1', status: 'queued' });
  });

  it('adds keywords as an array', async () => {
    api().post('/sites/s1/keywords', { keywords: ['a', 'b'] }).reply(200, { ok: true, data: {} });
    const result = await appTester(App.creates.add_keywords.operation.perform, { authData, inputData: { site_id: 's1', keywords: ['a', ' b ', ''] } });
    expect(result.added).toBe(2);
  });

  it('saves knowledge from a URL and rejects URL plus text', async () => {
    api().post('/sites/s1/knowledge', { url: 'https://acme.example/about' }).reply(200, { ok: true, data: { knowledge_id: 'k1' } });
    const result = await appTester(App.creates.add_knowledge.operation.perform, { authData, inputData: { site_id: 's1', url: 'https://acme.example/about' } });
    expect(result.knowledge_id).toBe('k1');
    await expect(
      appTester(App.creates.add_knowledge.operation.perform, { authData, inputData: { site_id: 's1', url: 'https://x.example', text: 'hi' } }),
    ).rejects.toThrow('exactly one');
  });

  it('approves and publishes', async () => {
    api().post('/articles/a1/approve').reply(200, { ok: true, data: { ok: true } });
    api().post('/articles/a1/publish').reply(200, { ok: true, data: { queued: true } });
    expect(await appTester(App.creates.approve_article.operation.perform, { authData, inputData: { article_id: 'a1' } })).toEqual({ id: 'a1', ok: true });
    expect(await appTester(App.creates.publish_article.operation.perform, { authData, inputData: { article_id: 'a1' } })).toEqual({ id: 'a1', queued: true });
  });

  it('shows the API message when publishing is not allowed', async () => {
    api().post('/articles/a1/publish').reply(403, { ok: false, error: 'This API key is not allowed to publish.' });
    await expect(appTester(App.creates.publish_article.operation.perform, { authData, inputData: { article_id: 'a1' } })).rejects.toThrow('not allowed to publish');
  });
});

describe('searches', () => {
  it('finds an article with content', async () => {
    api()
      .get('/articles/a1')
      .query({ include_content: 'true' })
      .reply(200, { ok: true, data: { article: { id: 'a1', title: 'T' }, publications: [{ url: 'https://acme.example/t' }] } });
    const result = await appTester(App.searches.find_article.operation.perform, { authData, inputData: { article_id: 'a1', include_content: true } });
    expect(result).toEqual([{ id: 'a1', title: 'T', publications: [{ url: 'https://acme.example/t' }] }]);
  });

  it('returns no result for an unknown article', async () => {
    api().get('/articles/nope').reply(404, { ok: false, error: 'Article not found' });
    expect(await appTester(App.searches.find_article.operation.perform, { authData, inputData: { article_id: 'nope' } })).toEqual([]);
  });
});

describe('article dropdown', () => {
  it('lists articles across sites, newest first', async () => {
    api().get('/sites').reply(200, { ok: true, data: { sites: [{ id: 's1', name: 'A' }, { id: 's2', name: 'B' }] } });
    api().get('/sites/s1/articles').reply(200, { ok: true, data: { articles: [{ id: 'a1', title: 'One', status: 'review', created_at: '2026-12-01' }] } });
    api().get('/sites/s2/articles').reply(200, { ok: true, data: { articles: [{ id: 'a2', title: 'Two', status: 'published', created_at: '2026-12-02' }] } });
    const items = await appTester(App.triggers.article.operation.perform, { authData });
    expect(items.map((a) => [a.id, a.title])).toEqual([['a2', 'Two (published, B)'], ['a1', 'One (review, A)']]);
  });
});
