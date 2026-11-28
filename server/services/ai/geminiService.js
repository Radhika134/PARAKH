/**
 * geminiService.js — Server-side Google Gemini client for PARAKH Phase 7.
 *
 * Responsibilities:
 *   1. Initialize server-side Gemini client using official @google/genai SDK.
 *   2. Use model configurable via GEMINI_MODEL env var (defaulting to 'gemini-1.5-flash').
 *   3. Enforce request timeouts and structured JSON output mode.
 *   4. Explicitly reject missing/placeholder API keys (NEVER silently mock).
 *   5. Robust error handling for quota, network, timeout, and malformed responses.
 */

const { GoogleGenAI } = require('@google/genai');

class GeminiService {
  constructor() {
    this.defaultModel = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
    this.defaultTimeoutMs = 45000; // 45 seconds total timeout across retries/fallback
  }

  /**
   * Checks whether a valid Gemini API key is configured.
   * Rejects undefined, empty, or placeholder strings.
   * @returns {boolean}
   */
  isConfigured() {
    const key = process.env.GEMINI_API_KEY;
    if (!key || typeof key !== 'string') return false;
    const trimmed = key.trim();
    if (trimmed === '' || trimmed === 'your_gemini_api_key_here' || trimmed.startsWith('your_')) {
      return false;
    }
    return true;
  }

  /**
   * Returns an initialized GoogleGenAI instance.
   * @throws {Error} if GEMINI_API_KEY is not configured
   */
  getClient() {
    if (!this.isConfigured()) {
      const err = new Error('Gemini API key is not configured. Please set a valid GEMINI_API_KEY in the server environment.');
      err.code = 'ERR_GEMINI_NOT_CONFIGURED';
      err.statusCode = 503;
      throw err;
    }
    return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY.trim() });
  }

  /**
   * Generates structured JSON analysis from Gemini.
   *
   * @param {Object} promptPayload
   * @param {string} promptPayload.systemInstruction - Strict prompt instructions
   * @param {string} promptPayload.contents - Grounded evidence & product context
   * @param {Object} [options]
   * @param {string} [options.model] - Override model name
   * @param {number} [options.timeoutMs] - Override timeout
   * @param {Object} [options.clientOverride] - Used for injecting mock in unit tests
   * @returns {Promise<Object>} Parsed JSON object from Gemini response
   */
  async generateAnalysis(promptPayload, options = {}) {
    if (!promptPayload || !promptPayload.contents) {
      const err = new Error('Invalid prompt payload: contents is required.');
      err.code = 'ERR_INVALID_PROMPT';
      err.statusCode = 400;
      throw err;
    }

    const modelName = options.model || process.env.GEMINI_MODEL || this.defaultModel;
    const timeoutMs = options.timeoutMs || this.defaultTimeoutMs;
    const client = options.clientOverride || this.getClient();

    const requestPromise = (async () => {
      try {
        let response;
        const candidateModels = Array.from(new Set([
          modelName,
          'gemini-3.1-flash-lite',
          'gemini-3.6-flash',
          'gemini-3.7-flash',
          'gemini-3.5-flash',
          'gemini-3.8-flash'
        ]));

        const perAttemptLimit = Math.min(15000, timeoutMs);
        const callModelWithTimeout = (mName) => {
          let t;
          return Promise.race([
            client.models.generateContent({
              model: mName,
              contents: promptPayload.contents,
              config: {
                systemInstruction: promptPayload.systemInstruction,
                responseMimeType: 'application/json',
                temperature: 0.1,
              }
            }),
            new Promise((_, rej) => {
              t = setTimeout(() => rej(new Error(`Attempt on ${mName} timed out after ${perAttemptLimit}ms`)), perAttemptLimit);
            })
          ]).finally(() => clearTimeout(t));
        };

        let lastErr = null;
        for (const currentModel of candidateModels) {
          try {
            response = await callModelWithTimeout(currentModel);
            if (response && response.text) break;
          } catch (modelErr) {
            lastErr = modelErr;
            console.warn(`[GeminiService] ${currentModel} failed (${modelErr.message.slice(0, 80)}). Trying next model...`);
          }
        }

        if (!response && lastErr) {
          const errMsg = lastErr.message || '';
          if (errMsg.includes('503') || errMsg.includes('high demand') || errMsg.includes('UNAVAILABLE')) {
            const err = new Error('AI analysis service is experiencing temporary peak demand. Please click Retry in a few moments.');
            err.code = 'ERR_AI_BUSY';
            err.statusCode = 503;
            throw err;
          }
          if (errMsg.includes('429') || errMsg.includes('RESOURCE_EXHAUSTED')) {
            const err = new Error('AI rate limit reached. Please wait a moment and try again.');
            err.code = 'ERR_GEMINI_QUOTA_EXCEEDED';
            err.statusCode = 429;
            throw err;
          }
          throw lastErr;
        }

        const rawText = response?.text;
        if (!rawText || typeof rawText !== 'string' || rawText.trim() === '') {
          const err = new Error('Gemini returned an empty response.');
          err.code = 'ERR_EMPTY_AI_RESPONSE';
          err.statusCode = 502;
          throw err;
        }

        // Clean possible markdown code fence (e.g. ```json ... ```)
        let cleanedJsonText = rawText.trim();
        if (cleanedJsonText.startsWith('```')) {
          cleanedJsonText = cleanedJsonText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
        }

        try {
          return JSON.parse(cleanedJsonText);
        } catch (parseErr) {
          const err = new Error(`Gemini response is not valid JSON: ${parseErr.message}`);
          err.code = 'ERR_MALFORMED_AI_RESPONSE';
          err.statusCode = 502;
          err.rawResponse = rawText;
          throw err;
        }

      } catch (apiErr) {
        // If it's already one of our custom error codes, rethrow
        if (apiErr.code && apiErr.code.startsWith('ERR_')) {
          throw apiErr;
        }

        const msg = apiErr.message || '';
        // Quota / rate limit errors
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.toLowerCase().includes('quota')) {
          const err = new Error('Gemini API rate limit or quota exceeded. Please try again later.');
          err.code = 'ERR_GEMINI_QUOTA_EXCEEDED';
          err.statusCode = 429;
          throw err;
        }

        // Authentication error
        if (msg.includes('API_KEY_INVALID') || msg.includes('401') || msg.includes('403')) {
          const err = new Error('The configured Gemini API key is invalid or unauthorized.');
          err.code = 'ERR_GEMINI_AUTH_FAILED';
          err.statusCode = 401;
          throw err;
        }

        // General upstream error
        const err = new Error(`Gemini API request failed: ${msg}`);
        err.code = 'ERR_GEMINI_API_FAILED';
        err.statusCode = 502;
        throw err;
      }
    })();

    // Timeout guard
    let timer;
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error(`Gemini API request timed out after ${timeoutMs}ms.`);
        err.code = 'ERR_GEMINI_TIMEOUT';
        err.statusCode = 504;
        reject(err);
      }, timeoutMs);
    });

    try {
      return await Promise.race([requestPromise, timeoutPromise]);
    } finally {
      clearTimeout(timer);
    }
  }
}

const geminiService = new GeminiService();
module.exports = geminiService;
