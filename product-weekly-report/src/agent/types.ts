export interface OKR {
  objective: string;
  keyResults: string[];
  owner: string;
}

export interface WorkItem {
  title: string;
  pmOwner: string;
  theme: string;
  status: 'now' | 'next' | 'later';
  jiraLink?: string;
  jiraKey?: string;
  description?: string;
}

export interface ShippedItem {
  title: string;
  pmOwner: string;
  description: string;
  shipDate: string;
  links: string[];
}

export interface SlippingItem {
  title: string;
  pmOwner: string;
  originalEta: string;
  newEta: string;
  reason: string;
}

export interface SourceRef {
  label: string;
  url: string;
  type: 'jira' | 'confluence' | 'outlook' | 'teams' | 'sharepoint';
}

export interface ReportData {
  weekOf: string;
  generatedAt: string;
  executiveSummary: string;
  okrs: OKR[];
  nowNextLater: {
    now: WorkItem[];
    next: WorkItem[];
    later: WorkItem[];
  };
  shipped: ShippedItem[];
  slipping: SlippingItem[];
  decisions: string[];
  blockers: string[];
  sources: SourceRef[];
}
