const { GoogleGenAI, Type } = require('@google/genai');
const { requestAI, AIRequestError } = require('./aiRequest');

let ai;

const nodeSchema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      label: { type: Type.STRING, description: 'The name of the node, e.g., Software Engineer, Science, Physics' },
      description: { type: Type.STRING, description: 'A brief description of the career path, subject, or stream' },
      icon: { type: Type.STRING, description: 'A single emoji representing the node' },
      category: { 
        type: Type.STRING, 
        enum: ['class', 'stream', 'subject', 'branch', 'job', 'skill'],
        description: 'The type of node'
      },
      tags: { 
        type: Type.ARRAY, 
        items: { type: Type.STRING },
        description: 'Relevant search tags or keywords'
      }
    },
    required: ['label', 'description', 'icon', 'category', 'tags']
  }
};

const summarySchema = {
  type: Type.OBJECT,
  properties: {
    outcomes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'List of 3 to 5 realistic career outcomes or job roles at the end of this path.'
    },
    advice: {
      type: Type.STRING,
      description: 'A detailed, step-by-step explanation of what to do at each node in the path. Include actionable advice. Use newlines to format into paragraphs.'
    },
    estimatedTimeline: {
      type: Type.STRING,
      description: 'An estimated timeline for the entire path, e.g., "4–5 years (Degree + Entry level)".'
    }
  },
  required: ['outcomes', 'advice', 'estimatedTimeline']
};

/**
 * Helper to call Gemini AI with exponential backoff retries for 503/429 errors.
 */
async function callAIWithRetry(prompt, schema) {
  if (!process.env.GEMINI_API_KEY) throw new AIRequestError('AI_AUTH_FAILED');
  return requestAI(async (signal) => {
    ai ||= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || 'gemini-flash-latest',
      contents: prompt,
      config: {
        abortSignal: signal,
        httpOptions: { timeout: 10000, retryOptions: { attempts: 1 } },
        responseMimeType: 'application/json',
        responseSchema: schema,
      }
    });
    try {
      return JSON.parse(response.text);
    } catch {
      throw new AIRequestError('AI_INVALID_RESPONSE');
    }
  });
}

/**
 * Generate a list of nodes based on a search query.
 */
async function generateSearchNodes(query) {
  const prompt = `You are a career counseling assistant. A user has searched for "${query}". 
Generate 3 to 5 nodes related to this search query that could be starting points or direct answers for their career path.
The category must be one of: 'class', 'stream', 'subject', 'branch', 'job', 'skill'.`;

  return callAIWithRetry(prompt, nodeSchema);
}

/**
 * Generate a list of child nodes based on a parent node.
 */
async function generateChildNodes(parentNode, allowedCategories) {
  const prompt = `You are a career counseling assistant. A user is looking at the following career node:
Label: ${parentNode.label}
Category: ${parentNode.category}
Description: ${parentNode.description}

Generate 3 to 5 logical next steps or child options (nodes) for a student exploring this path.
For example, if the parent is a 'stream' like 'Science', the children could be 'subjects' or 'branches' or specific 'jobs'.
If the parent is a 'job', the children could be 'skills' required or related specialized 'jobs'.
Use only these next-step categories: ${allowedCategories.join(', ')}. Do not repeat the parent.`;

  return callAIWithRetry(prompt, nodeSchema);
}

/**
 * Generate a detailed career summary based on an ordered path of nodes.
 */
async function generatePathSummary(nodes) {
  const pathString = nodes.map(n => `[${n.category.toUpperCase()}] ${n.label} - ${n.description}`).join('\n -> ');
  const prompt = `You are an expert career counselor. A user has selected the following career path sequence:
${pathString}

Generate a detailed career summary for this exact path. 
1. "outcomes": Provide 3 to 5 specific career outcomes, job titles, or opportunities that result from this path.
2. "advice": Provide a detailed, step-by-step breakdown of what the user needs to do at EACH node in this path. Be specific, actionable, and encouraging. Use multiple paragraphs for readability.
3. "estimatedTimeline": Provide a realistic time estimate to complete this path.`;

  return callAIWithRetry(prompt, summarySchema);
}

module.exports = {
  generateSearchNodes,
  generateChildNodes,
  generatePathSummary
};
