import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

export function getGeminiApiKey(): string {
  return (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    ''
  ).trim();
}

export function getMissingGeminiEnvVars(): string[] {
  return getGeminiApiKey() ? [] : ['GEMINI_API_KEY'];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in Vercel Environment Variables, AI Studio Secrets, or .env.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const LANGUAGE_LABELS: Record<string, string> = {
  ta: 'Tamil',
  en: 'English',
  hi: 'Hindi',
  te: 'Telugu',
  ml: 'Malayalam',
  kn: 'Kannada',
  'ta-en': 'Tamil-English (Tanglish)',
  'hi-en': 'Hindi-English (Hinglish)',
};

export interface VoiceAssistantTurnOutput {
  reply: string;
  nextWorkflowStep: 'business' | 'product' | 'cost' | 'intelligence' | 'confirm';
  needsNumericConfirmation: boolean;
  interpretedAmountInr: number | null;
  confirmationPrompt: string | null;
  extractedProduct: {
    name: string | null;
    category: string | null;
    materialsSummary: string | null;
    productionMethod: string | null;
    craftsmanshipNotes: string | null;
    batchQuantity: number | null;
    rawMaterialCost: number | null;
    labourCost: number | null;
    packagingCost: number | null;
    transportationCost: number | null;
    otherExpenses: number | null;
    suggestedSellingPrice: number | null;
    description: string | null;
    marketingLine: string | null;
  };
}

export async function processVoiceBusinessTurn(params: {
  message: string;
  language: string;
  workflowStep: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  businessName?: string;
}): Promise<VoiceAssistantTurnOutput> {
  const ai = getGeminiClient();
  const langLabel = LANGUAGE_LABELS[params.language] || 'Tamil-English (Tanglish)';

  const systemInstruction = `You are VoiceFirst, a patient, friendly, practical AI business helper for Indian small business owners, street vendors, artisans, and local manufacturers.
Respond in ${langLabel} using warm, natural, clear everyday words (no technical jargon).
Ask ONLY ONE useful question at a time following the 5-step workflow:
1) business (business type, products, location, customers)
2) product (product name, materials, source, process, quality, production time, measurements)
3) cost (raw material cost, labour, packaging, transport, electricity/other, batch quantity)
4) intelligence (compute unit cost, suggested price, margin, description, marketing line)
5) confirm (ask user to review and confirm extracted numbers before saving)

CRITICAL RULES:
- Never silently assume an unclear financial amount or quantity. Whenever the user mentions any rupee amount or cost (e.g. "இந்த பொருளுக்கு 250 ரூபாய் செலவாகுது" or "250 rupees"), set needsNumericConfirmation = true, set interpretedAmountInr to the numeric INR amount, and clearly state the interpreted ₹ amount in confirmationPrompt and reply for confirmation.
- Only include confirmed facts in extractedProduct; leave unknown fields null.
- Current business: ${params.businessName || 'New Entrepreneur'}.
- Current workflow step: ${params.workflowStep}.`;

  const historyText = (params.history ?? [])
    .slice(-10)
    .map((h) => `${h.role === 'user' ? 'Entrepreneur' : 'VoiceFirst'}: ${h.content}`)
    .join('\n');

  const prompt = historyText
    ? `Conversation so far:\n${historyText}\n\nLatest entrepreneur message:\n${params.message}`
    : `Latest entrepreneur message:\n${params.message}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING },
          nextWorkflowStep: {
            type: Type.STRING,
            enum: ['business', 'product', 'cost', 'intelligence', 'confirm'],
          },
          needsNumericConfirmation: { type: Type.BOOLEAN },
          interpretedAmountInr: { type: Type.NUMBER, nullable: true },
          confirmationPrompt: { type: Type.STRING, nullable: true },
          extractedProduct: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, nullable: true },
              category: { type: Type.STRING, nullable: true },
              materialsSummary: { type: Type.STRING, nullable: true },
              productionMethod: { type: Type.STRING, nullable: true },
              craftsmanshipNotes: { type: Type.STRING, nullable: true },
              batchQuantity: { type: Type.INTEGER, nullable: true },
              rawMaterialCost: { type: Type.NUMBER, nullable: true },
              labourCost: { type: Type.NUMBER, nullable: true },
              packagingCost: { type: Type.NUMBER, nullable: true },
              transportationCost: { type: Type.NUMBER, nullable: true },
              otherExpenses: { type: Type.NUMBER, nullable: true },
              suggestedSellingPrice: { type: Type.NUMBER, nullable: true },
              description: { type: Type.STRING, nullable: true },
              marketingLine: { type: Type.STRING, nullable: true },
            },
          },
        },
        required: ['reply', 'nextWorkflowStep', 'needsNumericConfirmation', 'extractedProduct'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response.');
  }
  return JSON.parse(rawText) as VoiceAssistantTurnOutput;
}

export async function transcribeAudioBuffer(params: {
  base64Audio: string;
  mimeType: string;
  language: string;
}): Promise<string> {
  const ai = getGeminiClient();
  const langLabel = LANGUAGE_LABELS[params.language] || 'Tamil or English';

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType,
            data: params.base64Audio,
          },
        },
        {
          text: `Transcribe this spoken business note accurately. Expected language is ${langLabel} (code-switching such as Tamil-English or Hindi-English is common). Preserve spoken rupee numbers accurately. Return only the clean transcript text.`,
        },
      ],
    },
  });

  return (response.text ?? '').trim();
}

export async function generateSpeechWav(params: {
  text: string;
  language: string;
}): Promise<string | null> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: params.text.slice(0, 1200),
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ?? null;
  return base64Audio;
}

export async function generateMarketingCopy(params: {
  productName: string;
  category?: string | null;
  materialsSummary?: string | null;
  productionMethod?: string | null;
  craftsmanshipNotes?: string | null;
  sellingPrice: number;
  description?: string | null;
  channel: string;
  language: string;
  tone: string;
  length: string;
  businessName: string;
}): Promise<{ title: string; content: string }> {
  const ai = getGeminiClient();
  const langLabel = LANGUAGE_LABELS[params.language] || 'English';

  const prompt = `Create marketing content for a small business product using ONLY the confirmed facts below.
STRICT RULE: Do NOT invent certifications (ISO, GI tag, organic certified), fake awards, medical claims, or unverified origin claims. Only use facts provided here:
- Business: ${params.businessName}
- Product Name: ${params.productName}
- Category: ${params.category || 'Handcrafted product'}
- Selling Price: ₹${params.sellingPrice}
- Materials: ${params.materialsSummary || 'Not specified'}
- Production Method: ${params.productionMethod || 'Not specified'}
- Craftsmanship Notes: ${params.craftsmanshipNotes || 'Not specified'}
- Existing Description: ${params.description || 'Not specified'}

Target Channel: ${params.channel}
Language: ${langLabel}
Tone: ${params.tone}
Length: ${params.length}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          content: { type: Type.STRING },
        },
        required: ['title', 'content'],
      },
    },
  });

  return JSON.parse((response.text ?? '{}').trim()) as { title: string; content: string };
}
