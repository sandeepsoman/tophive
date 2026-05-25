import axios from 'axios';

const baseURL = process.env.ATLASSIAN_BASE_URL;
const email = process.env.ATLASSIAN_EMAIL;
const token = process.env.ATLASSIAN_API_TOKEN;
const projectKeys = (process.env.ATLASSIAN_PRODUCT_PROJECT_KEYS || '').split(',').map(k => k.trim()).filter(Boolean);

function auth() {
  return Buffer.from(`${email}:${token}`).toString('base64');
}

async function jiraGet(path: string, params?: Record<string, string | number>) {
  const res = await axios.get(`${baseURL}/rest/api/3${path}`, {
    headers: { Authorization: `Basic ${auth()}`, Accept: 'application/json' },
    params,
  });
  return res.data;
}

function projectJql() {
  if (projectKeys.length === 0) return '';
  return `project in (${projectKeys.join(',')})`;
}

export async function getCompletedIssues(days: number) {
  const jql = `${projectJql()} AND status = Done AND updated >= -${days}d ORDER BY updated DESC`;
  const data = await jiraGet('/search', { jql, maxResults: 50, fields: 'summary,assignee,status,resolutiondate,customfield_10014' });
  return (data.issues || []).map((i: any) => ({
    key: i.key,
    title: i.fields.summary,
    assignee: i.fields.assignee?.displayName || 'Unassigned',
    resolvedDate: i.fields.resolutiondate,
    epic: i.fields.customfield_10014,
    url: `${baseURL}/browse/${i.key}`,
  }));
}

export async function getInProgressIssues() {
  const jql = `${projectJql()} AND status = "In Progress" ORDER BY updated DESC`;
  const data = await jiraGet('/search', { jql, maxResults: 50, fields: 'summary,assignee,status,duedate,customfield_10014' });
  return (data.issues || []).map((i: any) => ({
    key: i.key,
    title: i.fields.summary,
    assignee: i.fields.assignee?.displayName || 'Unassigned',
    dueDate: i.fields.duedate,
    epic: i.fields.customfield_10014,
    url: `${baseURL}/browse/${i.key}`,
  }));
}

export async function getUpcomingIssues(days: number) {
  const jql = `${projectJql()} AND status not in (Done, Closed) AND sprint in openSprints() ORDER BY priority ASC`;
  const data = await jiraGet('/search', { jql, maxResults: 50, fields: 'summary,assignee,status,duedate,priority,customfield_10014' });
  return (data.issues || []).map((i: any) => ({
    key: i.key,
    title: i.fields.summary,
    assignee: i.fields.assignee?.displayName || 'Unassigned',
    status: i.fields.status?.name,
    dueDate: i.fields.duedate,
    priority: i.fields.priority?.name,
    epic: i.fields.customfield_10014,
    url: `${baseURL}/browse/${i.key}`,
  }));
}

export async function getOverdueIssues() {
  const jql = `${projectJql()} AND status not in (Done, Closed) AND duedate < now() ORDER BY duedate ASC`;
  const data = await jiraGet('/search', { jql, maxResults: 30, fields: 'summary,assignee,status,duedate,customfield_10014' });
  return (data.issues || []).map((i: any) => ({
    key: i.key,
    title: i.fields.summary,
    assignee: i.fields.assignee?.displayName || 'Unassigned',
    dueDate: i.fields.duedate,
    status: i.fields.status?.name,
    epic: i.fields.customfield_10014,
    url: `${baseURL}/browse/${i.key}`,
  }));
}

export const jiraToolDefinitions = [
  {
    name: 'get_completed_issues',
    description: 'Get Jira issues that were completed (status=Done) in the last N days across product projects.',
    input_schema: {
      type: 'object',
      properties: { days: { type: 'number', description: 'Number of past days to look back (default: 7)' } },
      required: ['days'],
    },
  },
  {
    name: 'get_in_progress_issues',
    description: 'Get all Jira issues currently In Progress across product projects, with assignee (PM owner).',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'get_upcoming_issues',
    description: 'Get open Jira issues in the current sprint that are not yet started.',
    input_schema: {
      type: 'object',
      properties: { days: { type: 'number', description: 'Number of upcoming days to look ahead (default: 14)' } },
      required: ['days'],
    },
  },
  {
    name: 'get_overdue_issues',
    description: 'Get Jira issues that have a due date in the past and are not yet done — indicates slipping items.',
    input_schema: { type: 'object', properties: {} },
  },
];

export async function handleJiraTool(name: string, input: any) {
  switch (name) {
    case 'get_completed_issues': return getCompletedIssues(input.days ?? 7);
    case 'get_in_progress_issues': return getInProgressIssues();
    case 'get_upcoming_issues': return getUpcomingIssues(input.days ?? 14);
    case 'get_overdue_issues': return getOverdueIssues();
    default: throw new Error(`Unknown Jira tool: ${name}`);
  }
}
