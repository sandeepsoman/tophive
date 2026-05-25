import axios from 'axios';

const baseURL = process.env.ATLASSIAN_BASE_URL;
const email = process.env.ATLASSIAN_EMAIL;
const token = process.env.ATLASSIAN_API_TOKEN;
const spaceKeys = (process.env.CONFLUENCE_PRODUCT_SPACE_KEYS || '').split(',').map(k => k.trim()).filter(Boolean);

function auth() {
  return Buffer.from(`${email}:${token}`).toString('base64');
}

async function confluenceGet(path: string, params?: Record<string, string | number>) {
  const res = await axios.get(`${baseURL}/wiki/rest/api${path}`, {
    headers: { Authorization: `Basic ${auth()}`, Accept: 'application/json' },
    params,
  });
  return res.data;
}

export async function getRecentProductPages(days: number) {
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const spaceFilter = spaceKeys.length > 0 ? `space.key in (${spaceKeys.join(',')}) AND ` : '';
  const cql = `${spaceFilter}lastModified >= "${since}" AND type = page ORDER BY lastModified DESC`;
  const data = await confluenceGet('/content/search', { cql, limit: 30, expand: 'history.lastUpdated,version' });
  return (data.results || []).map((p: any) => ({
    title: p.title,
    url: `${baseURL}/wiki${p._links?.webui}`,
    lastUpdated: p.history?.lastUpdated?.when,
    updatedBy: p.history?.lastUpdated?.by?.displayName,
    space: p.space?.key,
  }));
}

export async function searchConfluence(query: string) {
  const spaceFilter = spaceKeys.length > 0 ? `space.key in (${spaceKeys.join(',')}) AND ` : '';
  const cql = `${spaceFilter}text ~ "${query}" AND type = page ORDER BY lastModified DESC`;
  const data = await confluenceGet('/content/search', { cql, limit: 20, expand: 'history.lastUpdated' });
  return (data.results || []).map((p: any) => ({
    title: p.title,
    url: `${baseURL}/wiki${p._links?.webui}`,
    lastUpdated: p.history?.lastUpdated?.when,
    updatedBy: p.history?.lastUpdated?.by?.displayName,
    excerpt: p.excerpt,
  }));
}

export const confluenceToolDefinitions = [
  {
    name: 'get_recent_product_pages',
    description: 'Get Confluence pages updated in the last N days in product spaces. Useful for finding release notes, decisions, and status updates.',
    input_schema: {
      type: 'object',
      properties: { days: { type: 'number', description: 'Number of past days to look back (default: 7)' } },
      required: ['days'],
    },
  },
  {
    name: 'search_confluence',
    description: 'Search Confluence pages by keyword. Use to find decision logs, roadmap docs, or specific product topics.',
    input_schema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Search query string' } },
      required: ['query'],
    },
  },
];

export async function handleConfluenceTool(name: string, input: any) {
  switch (name) {
    case 'get_recent_product_pages': return getRecentProductPages(input.days ?? 7);
    case 'search_confluence': return searchConfluence(input.query);
    default: throw new Error(`Unknown Confluence tool: ${name}`);
  }
}
