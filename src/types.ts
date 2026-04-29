export interface Lead {
  id?: string;
  company_name: string;
  decision_maker_name: string;
  decision_maker_title: string;
  linkedin_url: string;
  email?: string; // Added field
  trigger_event_summary: string;
  lead_score: number;
  custom_outreach_draft: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: any; 
}

export interface ScrapeResponse {
  text: string;
  title: string;
  url: string;
}
