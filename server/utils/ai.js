const { GoogleGenAI, Type } = require('@google/genai');

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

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
async function callAIWithRetry(prompt, schema, maxRetries = 3) {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not set');

  let lastError;
  for (let i = 0; i < maxRetries; i++) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-flash-latest',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: schema,
        }
      });
      return JSON.parse(response.text);
    } catch (error) {
      lastError = error;
      const isRetryable = error.status === 503 || error.status === 429 || error.message?.includes('503') || error.message?.includes('429');
      
      if (isRetryable && i < maxRetries - 1) {
        let delay = Math.pow(2, i) * 1000; // 1s, 2s, 4s
        const match = error.message?.match(/retry in ([\d\.]+)s/i);
        if (match && match[1]) {
           const requestedDelay = parseFloat(match[1]) * 1000;
           delay = Math.min(requestedDelay + 500, 20000); 
        }
        console.warn(`AI request failed with ${error.status}. Retrying in ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
      } else {
        throw error;
      }
    }
  }
  throw lastError;
}

/**
 * Generate a list of nodes based on a search query.
 */
async function generateSearchNodes(query) {
  const prompt = `You are a career counseling assistant. A user has searched for "${query}". 
Generate 3 to 5 nodes related to this search query that could be starting points or direct answers for their career path.
The category must be one of: 'class', 'stream', 'subject', 'branch', 'job', 'skill'.`;

  try {
    return await callAIWithRetry(prompt, nodeSchema);
  } catch (error) {
    console.error('Error generating search nodes:', error);
    return []; // For search, returning empty array is fine (silent fail)
  }
}

/**
 * Generate a list of child nodes based on a parent node.
 */
async function generateChildNodes(parentNode) {
  const prompt = `You are a career counseling assistant. A user is looking at the following career node:
Label: ${parentNode.label}
Category: ${parentNode.category}
Description: ${parentNode.description}

Generate 3 to 5 logical next steps or child options (nodes) for a student exploring this path.
For example, if the parent is a 'stream' like 'Science', the children could be 'subjects' or 'branches' or specific 'jobs'.
If the parent is a 'job', the children could be 'skills' required or related specialized 'jobs'.
The category must be one of: 'class', 'stream', 'subject', 'branch', 'job', 'skill'.`;

  try {
    return await callAIWithRetry(prompt, nodeSchema);
  } catch (error) {
    console.error('Error generating child nodes:', error);
    throw error; // Throw so the caller can return 500
  }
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

  try {
    return await callAIWithRetry(prompt, summarySchema);
  } catch (error) {
    console.error('Error generating path summary:', error);
    throw error;
  }
}

module.exports = {
  generateSearchNodes,
  generateChildNodes,
  generatePathSummary
};
