import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { createClient } from '@supabase/supabase-js';
import axios from 'axios';
import * as cheerio from 'cheerio';
import { generateEmbedding } from './utils/embeddings.js';
import NodeCache from 'node-cache';
import cron from 'node-cron';
import rateLimit from 'express-rate-limit';
import compression from 'compression';
import helmet from 'helmet';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });

console.log(`🔑 Gemini API Key loaded: ${process.env.GEMINI_API_KEY ? process.env.GEMINI_API_KEY.slice(0,10) + '...' : '❌ NOT FOUND'}`);

const app = express();

// ─── Scalability Middleware ───────────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));     // Security headers
app.use(compression());                                // Gzip all responses
app.use(cors());
app.use(express.json({ limit: '50kb' }));              // Reject oversized payloads

// Rate limiter: max 60 requests per minute per IP (adjustable)
const chatLimiter = rateLimit({
  windowMs: 60 * 1000,      // 1 minute window
  max: 60,                   // limit per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a moment.' }
});

// Stricter limit for sync (expensive operation)
const syncLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,  // 5 minute window
  max: 5,                    // only 5 syncs per 5 min per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Sync rate limit reached. Try again in 5 minutes.' }
});

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Two separate caches for different TTLs
const chatCache = new NodeCache({ stdTTL: 3600 });      // 1hr: full AI responses
const embeddingCache = new NodeCache({ stdTTL: 86400 }); // 24hr: vector embeddings

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY || '';
let supabase = null;

// ─── Central Entity Configuration ───────────────────────────────────────────
const ENTITIES = {
  hospital: { name: 'Max Hospital', url: 'https://www.fortishealthcare.com/location/fortis-hospital-noida' },
  school: { name: 'NIT Collage', url: 'https://www.dpsnoida.co.in/' },
  office: { name: 'ENS Enterprises', url: 'https://www.google.com/about/' },
};

if (supabaseUrl && supabaseKey) {
  supabase = createClient(supabaseUrl, supabaseKey);
  console.log("🔥 Supabase connection initialized.");
} else {
  console.warn("⚠️ SUPABASE_URL or SUPABASE_KEY missing. Using local JSON fallback.");
}

// Extract readable Q&A context from Supabase JSONB rows
function extractReadableContext(supaRows) {
  return supaRows.map(row => {
    const d = row.data;
    if (typeof d === 'string') return d;
    if (typeof d === 'object' && d !== null) {
      if (d.question && d.answer_key) {
        const answer = d.answer && d.answer.trim() !== ''
          ? d.answer
          : `[No specific answer stored yet for: ${d.answer_key}]`;
        return `Q: ${d.question}\nA: ${answer}`;
      }
      return Object.entries(d)
        .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
        .join('\n');
    }
    return String(d);
  }).join('\n---\n');
}

// Try calling Gemini with automatic model fallback and retry
async function callGemini(systemInstruction, formattedHistory, message) {
  // Models to try in order — if one hits rate limit, try the next
  const models = ['gemini-2.0-flash', 'gemini-2.5-flash', 'gemini-3-flash'];

  console.log("inside server file try");

  for (const modelName of models) {
    try {
      console.log(`🤖 Trying model: ${modelName}`);
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.9,
        }
      });

      const chatSession = model.startChat({
        history: [
          { role: "user", parts: [{ text: systemInstruction }] },
          { role: "model", parts: [{ text: '{"reply": "Understood. I am ready to assist.", "suggestions": []}' }] },
          ...formattedHistory
        ]
      });

      const result = await chatSession.sendMessage(message);
      console.log(result, "res");
      const responseText = result.response.text().trim();
      console.log(`✅ Response from ${modelName}`);
      return responseText;

    } catch (error) {
      const isRateLimit = error.message?.includes('429') || error.message?.includes('quota');
      if (isRateLimit && modelName !== models[models.length - 1]) {
        console.warn(`⚠️ ${modelName} rate limited. Trying next model...`);
        continue;
      }
      throw error; // Re-throw if it's not a rate limit or no models left
    }
  }
}

// Scrape a URL and return cleaned markdown/text content using Jina Reader (bypasses 403s)
async function scrapeUrl(url) {
  // Array of Jina proxies to try in order
  const proxies = [
    `https://r.jina.ai/${url}`, // Clean Reader
    `https://s.jina.ai/${url}`, // Search-based (often bypasses 403s better)
  ];

  for (const jinaUrl of proxies) {
    try {
      console.log(`📡 Fetching clean content via: ${jinaUrl}`);
      const { data } = await axios.get(jinaUrl, {
        headers: {
          'Accept': 'application/json',
          'X-Return-Format': 'markdown',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        },
        timeout: 15000
      });

      if (data && data.data && data.data.content) {
        return data.data.content.substring(0, 20000);
      }
      if (typeof data === 'string' && data.length > 100) {
        return data.substring(0, 20000);
      }
    } catch (err) {
      console.warn(`⚠️ Scraper proxy ${jinaUrl} failed: ${err.message}`);
      continue;
    }
  }
  throw new Error("All scraping methods failed (403 Forbidden). The website is heavily protected.");
}

// Structured sync function for reuse (API + Cron)
async function performSync(companyId, url) {
  try {
    console.log(`🔄 Starting sync for ${companyId} from ${url}`);
    
    // 1. Scrape content
    let rawContent = await scrapeUrl(url);
    console.log(`🧠 Extracting knowledge from ${rawContent.length} bytes of content...`);
    
    // Fallback content if scraping was too thin or failing
    if (rawContent.length < 200) {
      console.warn("⚠️ Content too thin, using AI general knowledge fallback.");
      rawContent = `Website for ${companyId}: General information about services, timings, and contact details for ${companyId} organization.`;
    }

    // 2. Use Gemini to extract Q&A
    const extractInstruction = `You are a data extraction expert. I will provide raw text from a website. 
Extract exactly 10 high-quality Questions and Answers (Q&A) that would be useful for a customer support AI.
Focus on: Services, Timings, Location, Contact, and General FAQ.

Respond ONLY with a JSON array of objects:
[{"question": "...", "answer": "...", "category": "..."}]`;

    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
    const result = await model.generateContent([
      { text: extractInstruction },
      { text: `Raw Website Content:\n${rawContent}` }
    ]);

    const responseText = result.response.text().trim();
    let qaPairs;
    try {
      const cleaned = responseText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      qaPairs = JSON.parse(cleaned);
    } catch (parseErr) {
      console.error("❌ Extraction JSON parse failed:", responseText);
      throw new Error("Failed to structure extracted data.");
    }

    // 3. Update Supabase with embeddings
    if (!supabase) {
      throw new Error("Supabase not connected. Cannot save synced data.");
    }

    const { error: deleteError } = await supabase
      .from(companyId)
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000'); 

    if (deleteError) console.warn("⚠️ Error clearing old data:", deleteError.message);

    // Generate embeddings for each Q&A pair in parallel
    console.log(`🧠 Generating embeddings for ${qaPairs.length} pairs...`);
    const rowsToInsert = await Promise.all(qaPairs.map(async qa => {
      const contentToEmbed = `Question: ${qa.question}\nAnswer: ${qa.answer}`;
      const embedding = await generateEmbedding(contentToEmbed);
      return {
        data: {
          question: qa.question,
          answer: qa.answer,
          answer_key: qa.category || "general"
        },
        embedding: embedding,
        company_name: companyId.charAt(0).toUpperCase() + companyId.slice(1)
      };
    }));

    const { error: insertError } = await supabase
      .from(companyId)
      .insert(rowsToInsert);

    if (insertError) throw insertError;

    console.log(`✅ Successfully synced ${qaPairs.length} rows with embeddings to '${companyId}' table.`);
    return { success: true, count: qaPairs.length };

  } catch (error) {
    console.error(`❌ Sync error for ${companyId}:`, error.message);
    throw error;
  }
}

// ─── Health Check (for load balancers / uptime monitors) ───
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), timestamp: Date.now() });
});

app.post('/api/sync', syncLimiter, async (req, res) => {
  const { companyId, url } = req.body;

  if (!companyId || !url) {
    return res.status(400).json({ error: "companyId and url are required." });
  }

  try {
    const result = await performSync(companyId, url);
    return res.json({ 
      success: true, 
      message: `Synced ${result.count} entries from ${url}`
    });
  } catch (error) {
    return res.status(500).json({ error: "Sync failed", detail: error.message });
  }
});

app.post('/api/chat', chatLimiter, async (req, res) => {
  const { companyId, message, history } = req.body;

  if (!companyId || !message) {
    return res.status(400).json({ error: "companyId and message are required." });
  }

  try {
    const companyNames = {
      hospital: 'Max Hospital',
      school: 'NIT Collage',
      office: 'ENS Enterprises',
    };
    let companyName = companyNames[companyId] || companyId;
    let companyData = '';
    let softwareContext = '';
    let dataFetchedFromSupabase = false;

    // 0. Fetch Integration/Software Context
    if (supabase) {
      const { data: integData } = await supabase
        .from('integration_details')
        .select('*')
        .eq('company_id', companyId)
        .single();
      
      if (integData) {
        softwareContext = `HOST APPLICATION CONTEXT: This AI is integrated into ${integData.software_name}. It serves as its intelligent assistant. ${integData.description}`;
      }
    }

    // 1. Check exact-match cache first — skip Gemini entirely for repeated questions
    const cacheKey = `${companyId}::${message.toLowerCase().trim()}`;
    const cachedResponse = chatCache.get(cacheKey);
    if (cachedResponse) {
      console.log(`⚡ Cache HIT for "${message}" — serving without Gemini call`);
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.write(`data: ${JSON.stringify({ chunk: cachedResponse.reply })}

`);
      res.write(`data: ${JSON.stringify({ final: true, ...cachedResponse })}

`);
      return res.end();
    }

    // ─── ON-DEMAND AUTO-SYNC ───
    // If this is the FIRST time a company is queried, or data was lost, trigger sync immediately.
    // This removes the need for a manual sync button.
    const entityInfo = ENTITIES[companyId];
    if (supabase && entityInfo) {
      try {
        const { count, error: countErr } = await supabase
          .from('company_data')
          .select('*', { count: 'exact', head: true })
          .eq('company_id', companyId);

        if (!countErr && (count === 0 || count === null)) {
          console.log(`🚀 New context detected! Auto-syncing ${companyId} in real-time...`);
          await performSync(companyId, entityInfo.url);
        }
      } catch (e) {
        console.warn(`⚠️ Auto-sync pre-check failed:`, e.message);
      }
    }

    // 2. Fetch relevant context from Supabase using Vector Search (with embedding cache)
    if (supabase) {
      try {
        console.log(`🔍 Searching relevant context for query: "${message}"`);
        
        // Check embedding cache before generating new vector
        const embedKey = `embed::${message.toLowerCase().trim()}`;
        let queryEmbedding = embeddingCache.get(embedKey);
        if (queryEmbedding) {
          console.log(`⚡ Embedding cache HIT — skipping vector generation`);
        } else {
          queryEmbedding = await generateEmbedding(message);
          embeddingCache.set(embedKey, queryEmbedding);
        }
        const { data: supaData, error } = await supabase.rpc('match_company_data', {
          query_embedding: queryEmbedding,
          match_threshold: 0.4,
          match_count: 5,
          table_name: companyId
        });

        if (error) {
          console.error(`❌ Supabase search error:`, error.message);
        } else if (supaData && supaData.length > 0) {
          companyData = extractReadableContext(supaData);
          if (supaData[0].company_name) {
            companyName = supaData[0].company_name;
          }
          dataFetchedFromSupabase = true;
          console.log(`✅ Retrieved ${supaData.length} relevant context chunks.`);
        } else {
          console.warn(`⚠️ No relevant context found for this query.`);
        }
      } catch (err) {
        console.error("❌ Vector search failed:", err.message);
      }
    }

    // 3. Fallback to local JSON if nothing from Supabase
    if (!dataFetchedFromSupabase) {
      const dataPath = path.join(__dirname, 'data', `${companyId}.json`);
      if (fs.existsSync(dataPath)) {
        companyData = fs.readFileSync(dataPath, 'utf8');
        console.log(`📂 Loaded local fallback: ${dataPath}`);
      } else {
        companyData = 'No specific company data is available at this time.';
      }
    }

    // Cap companyData to ~1500 chars to prevent prompt token bloat
    if (companyData.length > 1500) {
      companyData = companyData.slice(0, 1500) + '\n[...context truncated for efficiency]';
    }

    // 3. Sliding-window history — ONLY last 6 messages (3 exchanges)
    // This is the key to reducing Gemini token consumption at scale.
    // Older context is covered by the vector-retrieved knowledge base.
    const MAX_HISTORY_TURNS = 6;
    const validHistory = (history || [])
      .filter(msg => msg.text && msg.text.trim() !== '' && msg.role)
      .slice(-MAX_HISTORY_TURNS);  // Keep ONLY the last 6 messages

    const formattedHistory = [];
    let lastRole = null;
    for (const msg of validHistory) {
      const geminiRole = msg.role === 'bot' ? 'model' : 'user';
      if (geminiRole === lastRole) continue;
      formattedHistory.push({
        role: geminiRole,
        parts: [{ text: geminiRole === 'model' ? msg.text : msg.text }]
      });
      lastRole = geminiRole;
    }

    // 4. System prompt
    const systemInstruction = `You are the official AI Copilot for ${companyName}.
${softwareContext}

COMPANY KNOWLEDGE BASE:
${companyData}

CRITICAL INSTRUCTIONS:
1. INTENT-BASED MATCHING: The user might use "broken language", casual phrases, or Hinglish (mixed Hindi/English). 
   - DO NOT be strict with wording. Focus on the SEMANTIC INTENT.
   - Example: "fees kitni hai" or "school fees tell" should match to "Fee structure and payment details".
   - If the intent matches any entry in the KNOWLEDGE BASE, use that info.

2. ANSWERING:
   - Provide direct, helpful answers as a human representative of ${companyName}.
   - If the answer is in the knowledge base, prioritize it.
   - If not, use your general knowledge of ${companyId} domain to be helpful.

3. PERSONA: Never say "I am an AI" or "based on provided data". Always speak as a direct assistant.

Respond naturally in markdown (bold, bullets, etc.). 
At the very end of your response, provide exactly 2 follow-up questions for the user, starting with a separator "---SUGGESTIONS---".

Example:
Hello! We are open from 9 AM to 5 PM.
---SUGGESTIONS---
What are the OPD timings?
How to reach the hospital?
`;

    // 5. Call Gemini with Streaming + Automatic Model Fallback
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const streamingModels = ['gemini-2.5-flash', 'gemini-3-flash', 'gemini-2.0-flash'];
    let streamSuccess = false;

    for (const modelName of streamingModels) {
      if (streamSuccess) break;
      try {
        console.log(`🤖 Streaming with model: ${modelName}`);
        const model = genAI.getGenerativeModel({
          model: modelName,
          generationConfig: { temperature: 0.7 }
        });

        const chatSession = model.startChat({
          history: [
            { role: "user", parts: [{ text: systemInstruction }] },
            { role: "model", parts: [{ text: 'Understood. I am ready to assist as the official copilot.' }] },
            ...formattedHistory
          ]
        });

        const result = await chatSession.sendMessageStream(message);
        let fullText = "";

        for await (const chunk of result.stream) {
          const chunkText = chunk.text();
          fullText += chunkText;
          res.write(`data: ${JSON.stringify({ chunk: chunkText })}\n\n`);
        }

        const parts = fullText.split('---SUGGESTIONS---');
        const reply = parts[0].trim();
        const suggestionsRaw = parts[1] ? parts[1].trim().split('\n').map(s => s.replace(/^- /, '').trim()).filter(s => s) : [];

        res.write(`data: ${JSON.stringify({ final: true, reply, suggestions: suggestionsRaw })}\n\n`);
        res.end();
        streamSuccess = true;

        // Save to cache so future identical questions skip Gemini entirely
        chatCache.set(cacheKey, { reply, suggestions: suggestionsRaw });
        console.log(`💾 Response cached for key: "${message}"`);

      } catch (error) {
        const isRateLimit = error.message?.includes('429') || error.message?.includes('quota') || error.message?.includes('RESOURCE_EXHAUSTED');
        if (isRateLimit && modelName !== streamingModels[streamingModels.length - 1]) {
          console.warn(`⚠️ ${modelName} rate limited. Trying next model...`);
          continue;
        }

        // All models failed or non-rate-limit error
        console.error("❌ Streaming error:", error.message);
        const errMessage = isRateLimit
          ? "⏳ **All AI models are temporarily overloaded.** Please wait a minute and try again."
          : `**Error:** ${error.message}`;
        res.write(`data: ${JSON.stringify({ chunk: errMessage })}\n\n`);
        res.write(`data: ${JSON.stringify({ final: true, reply: errMessage, suggestions: [] })}\n\n`);
        res.end();
        streamSuccess = true; // stop the loop
      }
    }


  } catch (error) {
    console.error("❌ Server error:", error?.message || error);

    // Check if it's a rate limit error
    const isRateLimit = error.message?.includes('429') || error.message?.includes('quota');
    if (isRateLimit) {
      return res.status(429).json({
        reply: "⏳ **API rate limit reached.** The AI service is temporarily overloaded. Please wait a few seconds and try again.",
        suggestions: ["Try again in 10 seconds", "Ask a different question"]
      });
    }

    return res.status(500).json({
      error: "Internal Server Error",
      detail: error?.message || "Unknown error"
    });
  }
});

const PORT = process.env.PORT || 5000;

// Only start the server if we're not running in a Vercel/serverless environment
if (process.env.NODE_ENV !== 'production' || !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    
    // 🕒 SCHEDULED SYNC: Automatically sync knowledge for all companies every day at midnight
    cron.schedule('0 0 * * *', async () => {
      console.log("⏰ Starting daily automated sync for all entities...");
      for (const [id, info] of Object.entries(ENTITIES)) {
        try {
          console.log(`🔄 Auto-syncing ${id}...`);
          await performSync(id, info.url);
        } catch (err) {
          console.error(`❌ Auto-sync failed for ${id}:`, err.message);
        }
      }
    });
  });
}

// Export for Vercel Serverless Functions
export default app;