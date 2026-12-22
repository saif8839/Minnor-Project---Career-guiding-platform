const { requestAI, AIRequestError } = require('./aiRequest');
const { resolveProvider, generateStructured } = require('./aiProvider');

function logAIFailure({ provider, operation, error, durationMs }) {
  const code = error instanceof AIRequestError ? error.code : 'AI_UNAVAILABLE';
  const status = Number.isFinite(error?.providerStatus) ? error.providerStatus : null;
  const attempts = Number.isFinite(error?.attempts) ? error.attempts : 1;
  const safeProvider = provider === 'gemini' || provider === 'groq' ? provider : 'unknown';
  const safeOperation = ['search', 'expansion', 'summary'].includes(operation) ? operation : 'unknown';
  // Only classification and timing are logged: never prompts, credentials or raw provider bodies.
  console.warn('[ai] request failed', JSON.stringify({
    event: 'ai_failure',
    provider: safeProvider,
    operation: safeOperation,
    code,
    providerStatus: status,
    attempts,
    durationMs: Math.max(0, Math.round(durationMs)),
  }));
}

/**
 * Call the explicitly configured provider with timeout and bounded retry safeguards.
 * There is no automatic fallback between providers.
 */
async function callAIWithRetry(prompt, kind) {
  const env = process.env;
  const started = Date.now();
  let provider = 'unknown';
  try {
    provider = resolveProvider(env);
    return await requestAI(
      signal => generateStructured({ prompt, kind, signal, env }),
    );
  } catch (error) {
    logAIFailure({ provider, operation: kind, error, durationMs: Date.now() - started });
    throw error;
  }
}

/**
 * Generate a list of nodes based on a search query.
 */
async function generateSearchNodes(query) {
  const prompt = `You are a career counseling assistant. A user has searched for "${query}". 
Generate 3 to 5 nodes related to this search query that could be starting points or direct answers for their career path.
The category must be one of: 'class', 'stream', 'subject', 'branch', 'job', 'skill'.`;

  return callAIWithRetry(prompt, 'search');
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

  return callAIWithRetry(prompt, 'expansion');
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

  return callAIWithRetry(prompt, 'summary');
}

module.exports = {
  generateSearchNodes,
  generateChildNodes,
  generatePathSummary,
};
