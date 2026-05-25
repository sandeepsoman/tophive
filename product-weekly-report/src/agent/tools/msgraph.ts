import axios from 'axios';
import ExcelJS from 'exceljs';

const tenantId = process.env.MICROSOFT_TENANT_ID;
const clientId = process.env.MICROSOFT_CLIENT_ID;
const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;
const userEmail = process.env.USER_EMAIL;
const teamsTeamId = process.env.TEAMS_TEAM_ID;
const teamsChannelId = process.env.TEAMS_PRODUCT_CHANNEL_ID;

let _accessToken: string | null = null;
let _tokenExpiry = 0;

async function getAccessToken(): Promise<string> {
  if (_accessToken && Date.now() < _tokenExpiry) return _accessToken;
  const res = await axios.post(
    `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`,
    new URLSearchParams({
      client_id: clientId!,
      client_secret: clientSecret!,
      scope: 'https://graph.microsoft.com/.default',
      grant_type: 'client_credentials',
    }),
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
  );
  _accessToken = res.data.access_token;
  _tokenExpiry = Date.now() + (res.data.expires_in - 60) * 1000;
  return _accessToken!;
}

async function graphGet(path: string, params?: Record<string, string>) {
  const token = await getAccessToken();
  const res = await axios.get(`https://graph.microsoft.com/v1.0${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    params,
  });
  return res.data;
}

async function graphPost(path: string, body: unknown) {
  const token = await getAccessToken();
  const res = await axios.post(`https://graph.microsoft.com/v1.0${path}`, body, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  return res.data;
}

export async function getRecentEmails(days: number, query?: string) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const filter = `receivedDateTime ge ${since}`;
  const search = query ? `&$search="${encodeURIComponent(query)}"` : '';
  const data = await graphGet(
    `/users/${userEmail}/messages?$filter=${encodeURIComponent(filter)}${search}&$top=30&$select=subject,from,receivedDateTime,bodyPreview,webLink`
  );
  return (data.value || []).map((m: any) => ({
    subject: m.subject,
    from: m.from?.emailAddress?.name,
    received: m.receivedDateTime,
    preview: m.bodyPreview?.slice(0, 300),
    url: m.webLink,
  }));
}

export async function getTeamsMessages(days: number) {
  if (!teamsTeamId || !teamsChannelId) return [];
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const data = await graphGet(
    `/teams/${teamsTeamId}/channels/${teamsChannelId}/messages?$filter=lastModifiedDateTime ge ${since}&$top=50`
  );
  return (data.value || []).map((m: any) => ({
    sender: m.from?.user?.displayName,
    content: m.body?.content?.replace(/<[^>]+>/g, '').slice(0, 400),
    timestamp: m.lastModifiedDateTime,
    url: m.webUrl,
  }));
}

export async function getSharepointFiles(days: number) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const data = await graphGet(
    `/users/${userEmail}/drive/root/search(q='product')?$filter=lastModifiedDateTime ge ${since}&$top=20&$select=name,webUrl,lastModifiedDateTime,id`
  );
  return (data.value || []).map((f: any) => ({
    name: f.name,
    url: f.webUrl,
    lastModified: f.lastModifiedDateTime,
    id: f.id,
  }));
}

export async function searchSharepoint(query: string) {
  const data = await graphGet(
    `/users/${userEmail}/drive/root/search(q='${encodeURIComponent(query)}')?$top=10&$select=name,webUrl,lastModifiedDateTime,id`
  );
  return (data.value || []).map((f: any) => ({
    name: f.name,
    url: f.webUrl,
    lastModified: f.lastModifiedDateTime,
    id: f.id,
  }));
}

export async function getSharepointFileContent(fileId: string) {
  const token = await getAccessToken();
  // Get download URL
  const meta = await graphGet(`/users/${userEmail}/drive/items/${fileId}`);
  const downloadUrl = meta['@microsoft.graph.downloadUrl'];

  if (!downloadUrl) return { error: 'No download URL available' };

  // Download the file
  const response = await axios.get(downloadUrl, { responseType: 'arraybuffer' });
  const buffer = Buffer.from(response.data);

  // Parse as Excel
  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer.buffer as ArrayBuffer);
    const sheets: Record<string, any[][]> = {};
    workbook.eachSheet((sheet) => {
      const rows: any[][] = [];
      sheet.eachRow((row) => {
        rows.push(row.values as any[]);
      });
      sheets[sheet.name] = rows;
    });
    return { fileName: meta.name, sheets };
  } catch {
    // Return as plain text if not Excel
    return { fileName: meta.name, text: buffer.toString('utf-8').slice(0, 5000) };
  }
}

export async function createOutlookDraft(subject: string, htmlBody: string, to: string[] = []) {
  const message = {
    subject,
    body: { contentType: 'HTML', content: htmlBody },
    toRecipients: to.map(addr => ({ emailAddress: { address: addr } })),
  };
  const draft = await graphPost(`/users/${userEmail}/messages`, message);
  return { draftId: draft.id, webLink: draft.webLink };
}

export const msgraphToolDefinitions = [
  {
    name: 'get_recent_emails',
    description: 'Get recent emails from Outlook matching optional keyword query.',
    input_schema: {
      type: 'object',
      properties: {
        days: { type: 'number', description: 'Number of past days (default: 7)' },
        query: { type: 'string', description: 'Optional keyword to filter emails' },
      },
      required: ['days'],
    },
  },
  {
    name: 'get_teams_messages',
    description: 'Get recent messages from the product Teams channel.',
    input_schema: {
      type: 'object',
      properties: { days: { type: 'number', description: 'Number of past days (default: 7)' } },
      required: ['days'],
    },
  },
  {
    name: 'get_sharepoint_files',
    description: 'List recently modified files in OneDrive/SharePoint related to product.',
    input_schema: {
      type: 'object',
      properties: { days: { type: 'number', description: 'Number of past days (default: 7)' } },
      required: ['days'],
    },
  },
  {
    name: 'search_sharepoint',
    description: 'Search OneDrive/SharePoint for files by name or keyword. Use to find RG_Okrs, product inventory, or themes files.',
    input_schema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Search term (e.g. "RG_Okrs", "Product inventory", "Product themes")' } },
      required: ['query'],
    },
  },
  {
    name: 'get_sharepoint_file_content',
    description: 'Download and parse the content of an Excel/spreadsheet file from OneDrive by its file ID. Returns all worksheet names and their row data. Use after search_sharepoint to read the actual file.',
    input_schema: {
      type: 'object',
      properties: { fileId: { type: 'string', description: 'The OneDrive file ID from search_sharepoint results' } },
      required: ['fileId'],
    },
  },
];

export async function handleMsgraphTool(name: string, input: any) {
  switch (name) {
    case 'get_recent_emails': return getRecentEmails(input.days ?? 7, input.query);
    case 'get_teams_messages': return getTeamsMessages(input.days ?? 7);
    case 'get_sharepoint_files': return getSharepointFiles(input.days ?? 7);
    case 'search_sharepoint': return searchSharepoint(input.query);
    case 'get_sharepoint_file_content': return getSharepointFileContent(input.fileId);
    default: throw new Error(`Unknown MS Graph tool: ${name}`);
  }
}
