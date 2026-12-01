const fs = require('fs');
const os = require('os');
const path = require('path');

let pipeline;
let env;

function configureTransformersEnv(transformersEnv) {
  if (!transformersEnv) return;
  transformersEnv.allowLocalModels = false;
  transformersEnv.useBrowserCache = false;

  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const cacheDir = path.join(os.tmpdir(), 'transformers-cache');
    fs.mkdirSync(cacheDir, { recursive: true });
    transformersEnv.cacheDir = cacheDir;
  }
}

// Try to load @xenova/transformers via require (in Node CJS) or dynamic import
try {
  const transformers = require('@xenova/transformers');
  pipeline = transformers.pipeline;
  env = transformers.env;
  configureTransformersEnv(env);
} catch (error) {
  // ESM or Jest environment — will attempt dynamic import in initialize()
}

class EmbeddingService {
  constructor() {
    this.extractor = null;
    this.modelName = 'Xenova/all-MiniLM-L6-v2';
    this.dimensions = 384;
    this.isInitializing = false;
    this.initPromise = null;
  }

  async initialize() {
    if (this.extractor) return;
    if (this.isInitializing) return this.initPromise;

    if (!pipeline) {
      try {
        const transformers = await import('@xenova/transformers');
        pipeline = transformers.pipeline || transformers.default?.pipeline;
        env = transformers.env || transformers.default?.env;
        configureTransformersEnv(env);
      } catch (dynamicImportErr) {
        console.warn('⚠️ @xenova/transformers unavailable, using deterministic mock fallback:', dynamicImportErr.message);
        return;
      }
    }

    if (!pipeline) {
      return;
    }

    this.isInitializing = true;
    this.initPromise = (async () => {
      try {
        console.log(`Loading embedding model: ${this.modelName}...`);
        this.extractor = await pipeline('feature-extraction', this.modelName);
        console.log('Embedding model loaded successfully.');
      } catch (error) {
        console.error('Failed to load embedding model:', error);
        throw error;
      } finally {
        this.isInitializing = false;
      }
    })();

    return this.initPromise;
  }

  /**
   * Generates a 384-dimensional vector embedding for the given text
   * @param {string} text - The input text to embed
   * @returns {Promise<number[]>} - 384-dimensional array
   */
  async generateEmbedding(text) {
    if (!text || text.trim() === '') {
      return new Array(this.dimensions).fill(0);
    }

    if (pipeline && !this.extractor) {
      await this.initialize();
    }

    if (this.extractor) {
      const output = await this.extractor(text, { pooling: 'mean', normalize: true });
      return Array.from(output.data);
    } else {
      // Deterministic Mock fallback (Sum of char codes mod 1, scaled, normalized)
      return this._generateMockEmbedding(text);
    }
  }

  _generateMockEmbedding(text) {
    const vector = new Array(this.dimensions).fill(0);
    for (let i = 0; i < text.length; i++) {
      vector[i % this.dimensions] += text.charCodeAt(i);
    }
    
    // Normalize mock vector
    const magnitude = Math.sqrt(vector.reduce((sum, val) => sum + val * val, 0));
    return magnitude === 0 ? vector : vector.map(val => val / magnitude);
  }
}

// Export a singleton instance
const embeddingService = new EmbeddingService();
module.exports = embeddingService;
