import {createRoot} from 'react-dom/client';
import {App} from '../frontend/app';
import '../frontend/style.css';
import data from './polarrank-site.json';

const API = 'https://polarrank.ai/api/v1/';
const json = (body: unknown) => new Response(JSON.stringify(body), {headers: {'content-type': 'application/json'}});
// The Polar Rank API answers from an export of Polar Rank's own site.
window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const id = data.site.id;
    if (url === `${API}sites`) return json({ok: true, data: {sites: [data.site]}});
    if (url === `${API}sites/${id}/keywords` && init?.method === 'POST')
        return json({ok: true, data: {added: JSON.parse(String(init.body)).keywords.length - 1}});
    if (url === `${API}sites/${id}/keywords`) return json({ok: true, data: {keywords: data.keywords}});
    if (url === `${API}sites/${id}/articles`) return json({ok: true, data: {articles: data.articles}});
    const a = data.articles.find(x => url === `${API}articles/${x.id}`);
    if (a)
        return json({ok: true, data: {article: a, publications: [{integration: 'polarrank.ai', kind: 'hosted', status: 'published', url: `https://polarrank.ai/blog/${a.slug}`, error: null}]}});
    return json({ok: false, error: `No route ${url}`});
}) as typeof fetch;

createRoot(document.getElementById('root')!).render(<App />);
