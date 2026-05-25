import 'dotenv/config';
import Anthropic from '@anthropic-ai/sdk';
import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { SYSTEM_PROMPT } from './prompts.js';
import { jiraToolDefinitions, handleJiraTool } from './tools/jira.js';
import { confluenceToolDefinitions, handleConfluenceTool } from './tools/confluence.js';
import { msgraphToolDefinitions, handleMsgraphTool } from './tools/msgraph.js';
import type { ReportData } from './types.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const allTools = [
  ...jiraToolDefinitions,
  ...confluenceToolDefinitions,
  ...msgraphToolDefinitions,
] as Anthropic.Tool[];

function weekOf(): string {
  const now = new Date();
  const day = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((day + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  return `${fmt(monday)}–${fmt(sunday)}, ${sunday.getFullYear()}`;
}

async function callTool(name: string, input: any): Promise<unknown> {
  console.log(`  [tool] ${name}`, JSON.stringify(input));
  try {
    if (jiraToolDefinitions.some(t => t.name === name)) return await handleJiraTool(name, input);
    if (confluenceToolDefinitions.some(t => t.name === name)) return await handleConfluenceTool(name, input);
    if (msgraphToolDefinitions.some(t => t.name === name)) return await handleMsgraphTool(name, input);
    throw new Error(`Unknown tool: ${name}`);
  } catch (err: any) {
    console.error(`  [tool-error] ${name}:`, err.message);
    return { error: err.message };
  }
}

export async function runAgent(): Promise<ReportData> {
  console.log('Generating weekly product report for week of', weekOf());

  const messages: Anthropic.MessageParam[] = [
    {
      role: 'user',
      content: `Generate the weekly product office report for the week of ${weekOf()}. Today's date is ${new Date().toISOString().slice(0, 10)}. Gather data from all available sources and return the complete JSON report.`,
    },
  ];

  let response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 8192,
    system: SYSTEM_PROMPT,
    tools: allTools,
    messages,
  });

  // Tool-use loop
  while (response.stop_reason === 'tool_use') {
    const toolUses = response.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');

    // Run tool calls (sequentially to avoid rate limits)
    const toolResults: Anthropic.ToolResultBlockParam[] = [];
    for (const tu of toolUses) {
      const result = await callTool(tu.name, tu.input);
      toolResults.push({
        type: 'tool_result',
        tool_use_id: tu.id,
        content: JSON.stringify(result),
      });
    }

    messages.push({ role: 'assistant', content: response.content });
    messages.push({ role: 'user', content: toolResults });

    response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 8192,
      system: SYSTEM_PROMPT,
      tools: allTools,
      messages,
    });
  }

  // Extract JSON from final response
  const text = response.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map(b => b.text)
    .join('');

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('Agent did not return a JSON report');

  const report: ReportData = JSON.parse(jsonMatch[0]);
  report.weekOf = report.weekOf || weekOf();
  report.generatedAt = new Date().toISOString();
  return report;
}

// Run when called directly
const outputDir = join(__dirname, '../../output');
mkdirSync(outputDir, { recursive: true });

const report = await runAgent();
const outPath = join(outputDir, `report-${new Date().toISOString().slice(0, 10)}.json`);
writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log('\nReport saved to', outPath);

// Also write report-data.json for the Vite dev server to pick up
const devPath = join(__dirname, '../../report-data.json');
writeFileSync(devPath, JSON.stringify(report, null, 2));
console.log('report-data.json updated for UI');
