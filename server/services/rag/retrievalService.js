const embeddingService = require('./embeddingService');
const vectorStoreService = require('./vectorStoreService');
const { getIngredientByCanonicalName } = require('../ingredientDbService');

class RetrievalService {
  /**
   * Performs semantic similarity retrieval and hybrid enrichment
   * @param {string} query - The search query (e.g. ingredient name)
   * @param {number} topK - Number of results to return
   * @returns {Object} - The retrieval results and canonical MongoDB data
   */
  async retrieve(query, topK = 5) {
    if (!query || query.trim() === '') {
      return {
        query,
        results: [],
        canonicalIngredient: null,
        metadata: {
          resultCount: 0,
          topK,
          message: 'Empty query provided'
        }
      };
    }

    // 1. Generate query embedding
    const queryEmbedding = await embeddingService.generateEmbedding(query);

    // 2. Perform Cosine Similarity search in the vector store
    // Use threshold 0.60 as per Phase 6 rules
    const vectorResults = await vectorStoreService.search(queryEmbedding, topK, 0.60);

    // 3. Perform Hybrid Enrichment: Lookup canonical ingredient safely
    const normalizedQuery = query.toLowerCase().trim();
    let canonicalIngredient = null;
    try {
      canonicalIngredient = await getIngredientByCanonicalName(normalizedQuery);
    } catch (dbErr) {
      // In degraded mode or disconnected db, canonicalIngredient remains null
      canonicalIngredient = null;
    }

    return {
      query,
      results: vectorResults.map(res => ({
        text: res.text,
        score: res.score,
        metadata: res.metadata
      })),
      canonicalIngredient: canonicalIngredient || null,
      metadata: {
        resultCount: vectorResults.length,
        topK,
        thresholdUsed: 0.60
      }
    };
  }
}

const retrievalService = new RetrievalService();
module.exports = retrievalService;
module.exports = retrievalService;
