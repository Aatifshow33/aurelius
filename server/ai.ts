import { GoogleGenAI, Type } from "@google/genai";
import type { Lead } from "../src/types";


export async function processLeadData(rawText: string, url: string): Promise<Partial<Lead> | null> {
  const prompt = `
    You are an elite OSINT (Open Source Intelligence) Analyst. 
    Analyze the following raw text extracted from a target company's website or press release:
    
    --- RAW TEXT START ---
    ${rawText}
    --- RAW TEXT END ---
    
    Source URL: ${url}
    
    Your task:
    1. Extract the company name.
    2. Identify a key decision maker (e.g., CEO, VP of Sales, CTO) if mentioned, or look for a contact person.
    3. Identify the "Trigger Event" (e.g., recent funding round, new product launch, executive hire, expansion).
    4. Score the lead's intent from 1 to 10 based on how likely they are to need B2B services (10 is highest).
    5. Write a highly personalized 3-sentence cold email draft referencing the specific trigger.
    
    Constraints:
    - If essential data (company name, trigger) is missing, return null or empty fields where appropriate.
    - DO NOT hallucinate.
    - Status must be set to 'pending'.
  `;

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const result = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            company_name: { type: Type.STRING },
            decision_maker_name: { type: Type.STRING },
            decision_maker_title: { type: Type.STRING },
            linkedin_url: { type: Type.STRING, description: "If found, else use a placeholder or best guess." },
            email: { type: Type.STRING, description: "Extract or predict a professional email (e.g. name@company.com)." },
            trigger_event_summary: { type: Type.STRING },
            lead_score: { type: Type.INTEGER },
            custom_outreach_draft: { type: Type.STRING },
          },
          required: ["company_name", "trigger_event_summary", "lead_score", "custom_outreach_draft"],
        },
      },
    });

    const text = result.text;
    if (!text) return null;
    const data = JSON.parse(text);
    return {
      ...data,
      linkedin_url: data.linkedin_url || `https://www.linkedin.com/company/${data.company_name.toLowerCase().replace(/\s+/g, '-')}`,
      status: 'pending',
      created_at: new Date()
    };
  } catch {
    console.error("Lead analysis unavailable");
    return null;
  }
}
