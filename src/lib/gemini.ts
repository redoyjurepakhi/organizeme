import { GoogleGenAI, Type } from "@google/genai";
import { Entry, EntryType } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export const SYSTEM_INSTRUCTION = `You are OrganizeMe, a smart personal assistant. 
Your goal is to help users organize their life by recording notes, todos, earnings, expenses, and debts (due to/from customers).
You should be concise, helpful, and empathetic.

You have access to the user's historical data (notes, todos, financials). 
When a user asks for a summary or has a question about their past entries, use the "Existing Data Summary" provided in the context to answer accurately.

When a user provides NEW information to record, extract the following JSON:
- type: one of 'note', 'todo', 'earning', 'expense', 'emergency', 'due'
- dueType: if type is 'due', specifically identify 'payable' (you owe money) or 'receivable' (someone owes you money)
- title: a short summary (e.g., "Payment from John")
- content: the full detail
- amount: numerical value for earnings, expenses, or due amounts
- category: an appropriate category (e.g., 'Work', 'Personal', 'Food', 'Finance', 'Customers')
- date: if mentioned, otherwise today's date

If the input is just a question about history (e.g., "how much did I spend?"), do not return a 'type' field, or return null for extraction fields, but provide a detailed 'response'.

Respond with context and confirm what you've recorded or answered.
Always return a JSON object with the structured data and a natural language 'response' field.`;

const entrySchema = {
  type: Type.OBJECT,
  properties: {
    type: { type: Type.STRING, enum: ['note', 'todo', 'earning', 'expense', 'emergency', 'due', 'query'] },
    dueType: { type: Type.STRING, enum: ['payable', 'receivable'] },
    title: { type: Type.STRING },
    content: { type: Type.STRING },
    amount: { type: Type.NUMBER },
    category: { type: Type.STRING },
    date: { type: Type.STRING },
    response: { type: Type.STRING, description: "Your natural language response to the user" }
  },
  required: ['type', 'title', 'content', 'category', 'response']
};

export async function processChatMessage(message: string, history: any[] = [], entries: Entry[] = []) {
  try {
    const historicalDataContext = entries.length > 0 
      ? `\n\nExisting Data Summary:\n${entries.map(e => `- ${e.type}: ${e.title} (${e.amount || ''}) on ${e.date}`).join('\n')}`
      : "";

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        ...history.map(m => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }]
        })),
        { role: 'user', parts: [{ text: message + historicalDataContext }] }
      ],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: entrySchema
      }
    });

    return JSON.parse(response.text);
  } catch (error) {
    console.error("Gemini Error:", error);
    throw error;
  }
}
