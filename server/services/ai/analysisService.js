/**
 * analysisService.js — Phase 7 AI Analysis & Grounded Personalization Engine
 *
 * Coordinates:
 *   1. Normalization of Phase 4 extracted product and ingredient data.
 *   2. User preferences normalization & deterministic avoidance matching.
 *   3. Phase 6 RAG evidence retrieval & MongoDB canonical ingredient enrichment.
 *   4. Gemini API reasoning via promptBuilderService & geminiService.
 *   5. Backend citation verification against actual retrieved evidence set.
 *   6. Assembly of evidence-grounded JSON transparency report.
 */

const retrievalService = require('../rag/retrievalService');
const { getIngredientByCanonicalName } = require('../ingredientDbService');
const { validateIngredient } = require('../extractionService');
const promptBuilderService = require('./promptBuilderService');
const geminiService = require('./geminiService');
const Preference = require('../../models/Preference');
const { isDbConnected } = require('../../config/db');

// Supported product categories
const VALID_CATEGORIES = ['food', 'skincare', 'supplements', 'unknown'];

class AnalysisService {
  /**
   * Normalizes and validates the incoming extraction payload.
   * @param {Object} extraction
   * @returns {Object} Normalized extraction data
   */
  normalizeExtractionInput(extraction) {
    if (!extraction || typeof extraction !== 'object') {
      const err = new Error('Extraction payload is required for AI analysis.');
      err.code = 'ERR_MISSING_EXTRACTION_PAYLOAD';
      err.statusCode = 400;
      throw err;
    }

    const product = extraction.product || {};
    const rawCategory = (product.category || 'unknown').toLowerCase();
    const category = VALID_CATEGORIES.includes(rawCategory) ? rawCategory : 'unknown';

    const rawIngredients = Array.isArray(extraction.ingredients) ? extraction.ingredients : [];

    // Protection: If extraction metadata explicitly flags ingredients not detected
    if (extraction.extractionMetadata?.ingredientsDetected === false) {
      const err = new Error('No ingredients were detected on this product label. Please scan the label section containing "Ingredients:" or enter ingredients manually before requesting AI analysis.');
      err.code = 'ERR_NO_INGREDIENTS_DETECTED';
      err.statusCode = 400;
      throw err;
    }

    if (rawIngredients.length === 0) {
      const err = new Error('Extraction payload contains an empty ingredients list. At least one ingredient is required.');
      err.code = 'ERR_EMPTY_INGREDIENTS';
      err.statusCode = 400;
      throw err;
    }

    if (rawIngredients.length > 100) {
      const err = new Error('Ingredients list exceeds maximum allowable limit of 100 items.');
      err.code = 'ERR_EXCESSIVE_INPUT';
      err.statusCode = 400;
      throw err;
    }

    // Deduplicate and normalize ingredient names while preserving original label text
    const seen = new Set();
    const normalizedIngredients = [];

    for (let idx = 0; idx < rawIngredients.length; idx++) {
      const item = rawIngredients[idx];
      let name = '';
      let originalText = '';
      let confidence = 75;
      let status = 'unverified';

      if (typeof item === 'string') {
        name = item.trim();
        originalText = item.trim();
      } else if (item && typeof item === 'object') {
        name = (item.name || '').trim();
        originalText = (item.originalText || item.name || '').trim();
        confidence = typeof item.confidence === 'number' ? item.confidence : (typeof item.extractionConfidence === 'number' ? item.extractionConfidence : 75);
        status = item.status || 'unverified';
      }

      if (!name) continue;

      // Filter out obvious OCR noise or corrupt fragments
      if (!validateIngredient(name, originalText)) {
        continue;
      }

      const lower = name.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        normalizedIngredients.push({
          name,
          originalText,
          confidence,
          status,
          position: normalizedIngredients.length + 1
        });
      }
    }

    if (normalizedIngredients.length === 0) {
      const err = new Error('No valid or recognizable ingredient names could be identified. Please scan a clearer image of the ingredient list or enter ingredients manually.');
      err.code = 'ERR_NO_INGREDIENTS_DETECTED';
      err.statusCode = 400;
      throw err;
    }

    const metadata = extraction.extractionMetadata || {};

    return {
      product: {
        name: (product.name || '').trim() || null,
        brand: (product.brand || '').trim() || null,
        category
      },
      ingredients: normalizedIngredients,
      warnings: Array.isArray(extraction.warnings) ? extraction.warnings : [],
      claims: Array.isArray(extraction.claims) ? extraction.claims : [],
      allergens: Array.isArray(extraction.allergens) ? extraction.allergens : [],
      nutrition: Array.isArray(extraction.nutrition) ? extraction.nutrition : [],
      usage: Array.isArray(extraction.usage) ? extraction.usage : [],
      extractionMetadata: {
        ocrConfidence: typeof metadata.ocrConfidence === 'number' ? metadata.ocrConfidence : 75,
        extractionConfidenceScore: typeof metadata.extractionConfidenceScore === 'number' ? metadata.extractionConfidenceScore : 75,
        lowConfidence: Boolean(metadata.lowConfidence || metadata.ocrConfidence < 60),
        uncertainties: Array.isArray(metadata.uncertainties) ? metadata.uncertainties : []
      }
    };
  }

  /**
   * Normalizes user preferences from request or database.
   * @param {Object} [explicitPreferences]
   * @param {string} [userId]
   * @returns {Promise<Object>}
   */
  async normalizePreferences(explicitPreferences = {}, userId = null) {
    let merged = {
      skin_type: '',
      skin_concerns: [],
      sensitivities: [],
      dietary_preferences: [],
      allergies: [],
      activeTags: [],
      avoidIngredients: []
    };

    // If userId provided and MongoDB connected, attempt to fetch stored preferences
    if (userId && isDbConnected()) {
      try {
        const stored = await Preference.findOne({ user_id: userId }).lean();
        if (stored) {
          if (stored.skin_type) merged.skin_type = stored.skin_type;
          if (Array.isArray(stored.skin_concerns)) merged.skin_concerns.push(...stored.skin_concerns);
          if (Array.isArray(stored.sensitivities)) merged.sensitivities.push(...stored.sensitivities);
          if (Array.isArray(stored.dietary_preferences)) merged.dietary_preferences.push(...stored.dietary_preferences);
          if (Array.isArray(stored.allergies)) merged.allergies.push(...stored.allergies);
          if (Array.isArray(stored.avoid_ingredients)) merged.avoidIngredients.push(...stored.avoid_ingredients);
          if (Array.isArray(stored.health_goals)) merged.activeTags.push(...stored.health_goals);
        }
      } catch (err) {
        console.warn('[AnalysisService] Could not load user preferences from DB:', err.message);
      }
    }

    // Merge explicitly passed preferences
    if (explicitPreferences && typeof explicitPreferences === 'object') {
      if (typeof explicitPreferences.skin_type === 'string' && explicitPreferences.skin_type.trim()) {
        merged.skin_type = explicitPreferences.skin_type.trim();
      }
      if (Array.isArray(explicitPreferences.skin_concerns)) {
        merged.skin_concerns.push(...explicitPreferences.skin_concerns);
      }
      if (Array.isArray(explicitPreferences.sensitivities)) {
        merged.sensitivities.push(...explicitPreferences.sensitivities);
      }
      if (Array.isArray(explicitPreferences.dietary_preferences)) {
        merged.dietary_preferences.push(...explicitPreferences.dietary_preferences);
      }
      if (Array.isArray(explicitPreferences.allergies)) {
        merged.allergies.push(...explicitPreferences.allergies);
      }
      if (Array.isArray(explicitPreferences.activeTags)) {
        merged.activeTags.push(...explicitPreferences.activeTags);
      }
      if (Array.isArray(explicitPreferences.avoidIngredients)) {
        merged.avoidIngredients.push(...explicitPreferences.avoidIngredients);
      }
      if (Array.isArray(explicitPreferences.avoid_ingredients)) {
        merged.avoidIngredients.push(...explicitPreferences.avoid_ingredients);
      }
    }

    // Clean and deduplicate strings
    const cleanList = (list) => Array.from(new Set(
      list.filter(x => typeof x === 'string' && x.trim().length > 0).map(x => x.trim())
    ));

    return {
      skin_type: merged.skin_type,
      skin_concerns: cleanList(merged.skin_concerns),
      sensitivities: cleanList(merged.sensitivities),
      dietary_preferences: cleanList(merged.dietary_preferences),
      allergies: cleanList(merged.allergies),
      activeTags: cleanList(merged.activeTags),
      avoidIngredients: cleanList(merged.avoidIngredients)
    };
  }

  /**
   * Filters normalized preferences to only those relevant to the product category.
   * Prevents skincare-specific criteria from being applied to food/supplements.
   */
  getRelevantPreferencesForCategory(preferences = {}, category = 'unknown') {
    const cat = (category || 'unknown').toLowerCase();
    const relevantPrefs = {
      skin_type: cat === 'skincare' || cat === 'unknown' ? (preferences.skin_type || '') : '',
      skin_concerns: cat === 'skincare' || cat === 'unknown' ? (preferences.skin_concerns || []) : [],
      sensitivities: preferences.sensitivities || [],
      dietary_preferences: cat === 'skincare' ? [] : (preferences.dietary_preferences || []),
      allergies: preferences.allergies || [],
      activeTags: preferences.activeTags || [],
      avoidIngredients: preferences.avoidIngredients || []
    };

    const preferencesConsideredList = [];
    if (relevantPrefs.skin_type) preferencesConsideredList.push(`${relevantPrefs.skin_type} Skin`);
    relevantPrefs.skin_concerns.forEach(c => preferencesConsideredList.push(c));
    relevantPrefs.sensitivities.forEach(s => preferencesConsideredList.push(s));
    relevantPrefs.allergies.forEach(a => preferencesConsideredList.push(`Allergy: ${a}`));
    relevantPrefs.dietary_preferences.forEach(d => preferencesConsideredList.push(d));
    relevantPrefs.avoidIngredients.forEach(x => preferencesConsideredList.push(`Avoid: ${x}`));
    relevantPrefs.activeTags.forEach(t => preferencesConsideredList.push(t));

    return {
      relevantPrefs,
      preferencesConsideredList: Array.from(new Set(preferencesConsideredList)),
      hasRelevantPrefs: preferencesConsideredList.length > 0
    };
  }

  /**
   * Deterministic matching for exact/alias-based avoidance, allergen, sensitivity, and dietary checks.
   * Identifies clear conflicts without relying on LLM guesswork.
   *
   * @param {Array} ingredients - Normalized ingredient objects
   * @param {Object} preferences - Category-relevant normalized preferences
   * @param {Map} canonicalMap - Matched canonical records
   * @returns {Array} List of deterministic match objects
   */
  findDeterministicMatches(ingredients, preferences, canonicalMap = new Map()) {
    const matches = [];
    const typedRules = [
      ...(preferences.allergies || []).map(rule => ({ rule, matchType: 'allergy' })),
      ...(preferences.avoidIngredients || []).map(rule => ({ rule, matchType: 'avoidance' })),
      ...(preferences.sensitivities || []).map(rule => ({ rule, matchType: 'sensitivity' })),
      ...(preferences.activeTags || []).map(rule => ({ rule, matchType: 'sensitivity' })),
      ...(preferences.dietary_preferences || []).map(rule => ({ rule, matchType: 'dietary' })),
    ];

    if (typedRules.length === 0) return matches;

    // Common patterns for allergens, sensitivities, and dietary quick tags
    const RULE_PATTERNS = {
      'fragrance-free': ['fragrance', 'parfum', 'aroma', 'synthetic fragrance'],
      'fragrance': ['fragrance', 'parfum', 'aroma', 'synthetic fragrance'],
      'paraben-free': ['methylparaben', 'propylparaben', 'butylparaben', 'ethylparaben', 'paraben'],
      'parabens': ['methylparaben', 'propylparaben', 'butylparaben', 'ethylparaben', 'paraben'],
      'sulfate-free': ['sodium lauryl sulfate', 'sodium laureth sulfate', 'sls', 'sles', 'sulfate', 'sulphate'],
      'alcohol-free': ['alcohol denat', 'ethanol', 'isopropyl alcohol', 'sd alcohol'],
      'silicone-free': ['dimethicone', 'cyclopentasiloxane', 'cyclomethicone', 'amodimethicone', 'siloxane'],
      'essential oils': ['essential oil', 'lavender', 'tea tree', 'eucalyptus', 'peppermint', 'rosemary', 'linalool', 'limonene', 'geraniol', 'citronellol'],
      'tree nuts': ['almond', 'walnut', 'cashew', 'hazelnut', 'pistachio', 'macadamia', 'shea', 'argan', 'prunus amygdalus'],
      'soy': ['soy', 'soya', 'soybean', 'glycine soja', 'soy lecithin', 'ins 322'],
      'dairy': ['milk', 'milk solids', 'whey', 'casein', 'lactose'],
      'gluten': ['wheat', 'wheat flour', 'gluten', 'barley', 'rye'],
      'lanolin': ['lanolin'],
      'salicylates': ['salicylic acid', 'salicylate', 'willow bark'],
      'gluten-free': ['wheat', 'wheat flour', 'gluten', 'barley', 'rye'],
      'milk-free': ['milk', 'milk solids', 'whey', 'casein', 'lactose'],
      'dairy-free': ['milk', 'milk solids', 'whey', 'casein', 'lactose'],
      'soy-free': ['soy', 'soya', 'soybean', 'soy lecithin', 'ins 322'],
      'nut-free': ['peanut', 'almond', 'walnut', 'cashew', 'hazelnut', 'pistachio']
    };

    const seenPairs = new Set();
    for (const { rule, matchType } of typedRules) {
      const lowerRule = rule.toLowerCase().trim();
      const targetKeywords = RULE_PATTERNS[lowerRule] || [lowerRule];

      for (const ing of ingredients) {
        const lowerName = ing.name.toLowerCase();
        const origName = (ing.originalText || '').toLowerCase();
        const canonical = canonicalMap.get(lowerName);

        let isMatched = false;
        let matchedKeyword = '';

        for (const kw of targetKeywords) {
          if (lowerName.includes(kw) || origName.includes(kw)) {
            isMatched = true;
            matchedKeyword = kw;
            break;
          }
          if (canonical && Array.isArray(canonical.aliases)) {
            if (canonical.aliases.some(a => a.toLowerCase().includes(kw))) {
              isMatched = true;
              matchedKeyword = kw;
              break;
            }
          }
        }

        if (isMatched) {
          const pairKey = `${lowerName}::${lowerRule}`;
          if (!seenPairs.has(pairKey)) {
            seenPairs.add(pairKey);
            matches.push({
              ingredient: ing.name,
              preference: rule,
              matchType,
              matchedKeyword,
              reason: matchType === 'allergy'
                ? `Confirmed allergen match for "${rule}" based on ingredient name or alias.`
                : matchType === 'avoidance'
                ? `Matches your explicit avoidance watchlist item "${rule}".`
                : `Matches your "${rule}" preference based on ingredient name or alias.`
            });
          }
        }
      }
    }

    return matches;
  }

  /**
   * Extracts safe internal lookup terms for explicit ingredient combination markers
   * (e.g., "Glyceryl Stearate [and] PEG-100 Stearate" -> ["Glyceryl Stearate", "PEG-100 Stearate"])
   * without altering the confirmed ingredient name or count.
   * Does NOT blindly split on the word "and".
   */
  extractLookupComponents(name) {
    if (!name || typeof name !== 'string') return [];
    const components = [];

    // Split only on explicit combination markers: [and], [&], +
    if (/\s*\[(?:and|&)\]\s*|\s+\+\s+/i.test(name)) {
      const parts = name
        .split(/\s*\[(?:and|&)\]\s*|\s+\+\s+/i)
        .map(p => p.trim())
        .filter(p => p.length >= 2);
      components.push(...parts);
    }

    // Also include parenthetical base/synonym (e.g., "Vitamin C (Ascorbic Acid)")
    const parenMatch = name.match(/^([^(]+?)\s*\(([^)]+)\)\s*$/);
    if (parenMatch) {
      const base = parenMatch[1].trim();
      const inner = parenMatch[2].trim();
      if (base.length >= 2) components.push(base);
      if (inner.length >= 2) components.push(inner);
    }

    return Array.from(new Set(components.filter(c => c.toLowerCase() !== name.trim().toLowerCase())));
  }

  /**
   * Normalizes an ingredient name for resilient matching between confirmed label names
   * and Gemini output (e.g., ignoring [and] brackets vs plain "and").
   */
  normalizeIngredientKey(name) {
    return (name || '')
      .toLowerCase()
      .replace(/[\[\]()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Performs RAG retrieval for extracted ingredients.
   * Limits queries to maxIngredients to control latency and avoid token blowup.
   *
   * @param {Array} ingredients - Normalized ingredient objects
   * @param {number} [maxIngredients=15]
   * @returns {Promise<{ evidenceChunks: Array, canonicalList: Array, validEvidenceMap: Map, evidenceCoverage: Object }>}
   */
  async retrieveEvidenceForIngredients(ingredients, maxIngredients = 15) {
    const targetIngredients = ingredients.slice(0, maxIngredients);
    const validEvidenceMap = new Map();
    const canonicalMap = new Map();
    const canonicalList = [];
    const evidenceChunks = [];
    const ingredientCoverage = {};

    const addRagResults = (ragResult, queryKey, validForThis) => {
      if (ragResult.canonicalIngredient) {
        const cName = ragResult.canonicalIngredient.canonical_name;
        if (!canonicalMap.has(cName.toLowerCase())) {
          canonicalMap.set(cName.toLowerCase(), ragResult.canonicalIngredient);
          canonicalList.push(ragResult.canonicalIngredient);
        }
        canonicalMap.set(queryKey.toLowerCase(), ragResult.canonicalIngredient);
      }

      if (ragResult.results && ragResult.results.length > 0) {
        for (const res of ragResult.results) {
          const meta = res.metadata || {};
          const id = meta.chunkId || res.id || `EVID_${validEvidenceMap.size + 1}`;

          const evidenceItem = {
            id,
            text: res.text,
            score: res.score,
            metadata: {
              sourceId: meta.sourceId || 'KS-REG',
              title: meta.title || 'Regulatory Standard',
              authority: meta.authority || 'REGULATORY_AUTHORITY',
              section: meta.section || '',
              year: meta.year || 2022,
              url: meta.url || '',
              chunkId: id
            }
          };

          if (!validEvidenceMap.has(id)) {
            validEvidenceMap.set(id, evidenceItem);
            evidenceChunks.push(evidenceItem);
          }
          if (!validForThis.includes(id)) {
            validForThis.push(id);
          }
        }
      }
    };

    for (const ing of targetIngredients) {
      const query = ing.name;
      try {
        const validForThis = [];
        const ragResult = await retrievalService.retrieve(query, 3);
        addRagResults(ragResult, query, validForThis);

        let usedComponentLookup = false;
        const matchedComponents = [];

        // If full combined name had no direct canonical/RAG match, check explicit components internally
        if (validForThis.length === 0 && !ragResult.canonicalIngredient) {
          const components = this.extractLookupComponents(query);
          for (const comp of components) {
            const compRag = await retrievalService.retrieve(comp, 2);
            const beforeCount = validForThis.length;
            addRagResults(compRag, comp, validForThis);
            if (compRag.canonicalIngredient || validForThis.length > beforeCount) {
              usedComponentLookup = true;
              matchedComponents.push(comp);
            }
          }
        }

        ingredientCoverage[ing.name] = {
          hasEvidence: validForThis.length > 0,
          evidenceIds: validForThis,
          hasCanonical: Boolean(ragResult.canonicalIngredient) || matchedComponents.length > 0,
          usedComponentLookup,
          matchedComponents
        };

      } catch (err) {
        console.warn(`[AnalysisService] RAG retrieval error for "${query}":`, err.message);
        ingredientCoverage[ing.name] = { hasEvidence: false, evidenceIds: [], hasCanonical: false, usedComponentLookup: false, matchedComponents: [] };
      }
    }

    return {
      evidenceChunks,
      canonicalList,
      canonicalMap,
      validEvidenceMap,
      ingredientCoverage
    };
  }

  /**
   * Verifies citations returned by Gemini against the actual retrieved evidence set.
   * Rejects any fabricated evidence IDs or invalid URLs.
   * Rebuilds citation metadata strictly from backend-stored knowledge source records.
   *
   * @param {Object} rawAnalysis - Parsed Gemini response
   * @param {Map} validEvidenceMap - Ground truth evidence map from retrieval
   * @param {Object} ingredientCoverage - Coverage per ingredient
   * @param {Array} deterministicMatches - Backend deterministic preference matches
   * @param {Object} extraction - Normalized product info
   * @returns {Object} Verified and structured report object
   */
  verifyAndGroundAnalysis(rawAnalysis, validEvidenceMap, ingredientCoverage, deterministicMatches, extraction, personalizationContext = {}) {
    const raw = rawAnalysis || {};
    const {
      hasRelevantPrefs = false,
      preferencesConsideredList = [],
      relevantPrefs = null
    } = personalizationContext;

    // 1. Rebuild evidence_citations from validated backend evidence only
    const verifiedCitations = [];
    const citedIdSet = new Set();

    if (Array.isArray(raw.evidence_citations)) {
      for (const cit of raw.evidence_citations) {
        const id = cit.evidence_id || cit.id;
        if (id && validEvidenceMap.has(id)) {
          const realEvidence = validEvidenceMap.get(id);
          const meta = realEvidence.metadata || {};

          if (!citedIdSet.has(id)) {
            citedIdSet.add(id);
            verifiedCitations.push({
              evidence_id: id,
              authority: meta.authority,
              source_name: meta.title,
              section: meta.section || '',
              year: meta.year || '',
              url: meta.url || '',
              quote: cit.quote || realEvidence.text.substring(0, 200)
            });
          }
        }
      }
    }

    // If Gemini didn't populate citations but cited evidenceIds in breakdown, add them
    const collectFromSection = (list) => {
      if (!Array.isArray(list)) return;
      list.forEach(item => {
        if (Array.isArray(item.evidenceIds)) {
          item.evidenceIds.forEach(id => {
            if (id && validEvidenceMap.has(id) && !citedIdSet.has(id)) {
              citedIdSet.add(id);
              const realEvidence = validEvidenceMap.get(id);
              const meta = realEvidence.metadata || {};
              verifiedCitations.push({
                evidence_id: id,
                authority: meta.authority,
                source_name: meta.title,
                section: meta.section || '',
                year: meta.year || '',
                url: meta.url || '',
                quote: realEvidence.text.substring(0, 200)
              });
            }
          });
        }
      });
    };

    const breakdown = raw.ingredient_breakdown || {};
    collectFromSection(breakdown.beneficial);
    collectFromSection(breakdown.sensitivities_allergens);
    collectFromSection(breakdown.additives_preservatives);
    collectFromSection(breakdown.all_ingredients);

    // 2. Filter invalid evidence IDs from all breakdown arrays
    const cleanEvidenceIds = (ids) => {
      if (!Array.isArray(ids)) return [];
      return ids.filter(id => validEvidenceMap.has(id));
    };

    const cleanCategorySection = (arr, tagField) => {
      if (!Array.isArray(arr)) return [];
      return arr.map(item => {
        const cleanIds = cleanEvidenceIds(item.evidenceIds);
        return {
          name: item.name || 'Unknown',
          [tagField]: item[tagField] || item.function || item.concern || item.purpose || 'Reported on label',
          evidence_tag: cleanIds.length > 0 ? (item.evidence_tag || 'Evidence Verified') : 'Unverified',
          evidenceIds: cleanIds
        };
      });
    };

    const cleanedBeneficial = cleanCategorySection(breakdown.beneficial, 'function');
    const cleanedSensitivities = cleanCategorySection(breakdown.sensitivities_allergens, 'concern');
    const cleanedAdditives = cleanCategorySection(breakdown.additives_preservatives, 'purpose');

    // 3. Assemble all_ingredients list ensuring all extracted ingredients are present
    const rawAll = Array.isArray(breakdown.all_ingredients) ? breakdown.all_ingredients : [];
    const allIngredientsMap = new Map();
    const normalizedIngredientsMap = new Map();
    rawAll.forEach(ing => {
      if (ing && ing.name) {
        allIngredientsMap.set(ing.name.toLowerCase(), ing);
        normalizedIngredientsMap.set(this.normalizeIngredientKey(ing.name), ing);
      }
    });

    const finalAllIngredients = extraction.ingredients.map(ing => {
      const lower = ing.name.toLowerCase();
      const normKey = this.normalizeIngredientKey(ing.name);
      const geminiIng = allIngredientsMap.get(lower) || normalizedIngredientsMap.get(normKey) || {};
      const coverage = ingredientCoverage[ing.name] || { hasEvidence: false, evidenceIds: [], usedComponentLookup: false, matchedComponents: [] };

      const rawIds = Array.isArray(geminiIng.evidenceIds) && geminiIng.evidenceIds.length > 0
        ? geminiIng.evidenceIds
        : coverage.evidenceIds;
      const cleanIds = cleanEvidenceIds(rawIds);
      const evidenceStatus = cleanIds.length > 0 ? 'SUPPORTED' : 'INSUFFICIENT_EVIDENCE';

      const prefFlags = Array.isArray(geminiIng.preferenceFlags) ? [...geminiIng.preferenceFlags] : [];
      const matchedForIng = deterministicMatches.filter(m => m.ingredient.toLowerCase() === lower);
      matchedForIng.forEach(m => {
        if (!prefFlags.includes(m.preference)) prefFlags.push(m.preference);
      });

      const uncertainties = Array.isArray(geminiIng.uncertainties) ? [...geminiIng.uncertainties] : [];
      if (coverage.usedComponentLookup && coverage.matchedComponents?.length > 0) {
        uncertainties.push(`Reference lookup matched individual component(s) (${coverage.matchedComponents.join(', ')}); evidence for one component does not automatically cover the entire blend.`);
      }
      if (evidenceStatus === 'INSUFFICIENT_EVIDENCE') {
        uncertainties.push('Insufficient verified evidence in our reference library.');
      }
      if (ing.confidence < 70) {
        uncertainties.push('Label text clarity was low for this item.');
      }

      // Deterministic preference relation when Gemini omits it
      let prefRelation = geminiIng.preference_relation || null;
      if (!prefRelation && matchedForIng.length > 0) {
        const primary = matchedForIng[0];
        if (primary.matchType === 'allergy') {
          prefRelation = `Known allergy conflict with "${primary.preference}".`;
        } else if (primary.matchType === 'avoidance') {
          prefRelation = `Conflicts with your explicit avoidance item "${primary.preference}".`;
        } else if (primary.matchType === 'dietary') {
          prefRelation = `Dietary preference consideration: ${primary.preference}.`;
        } else {
          prefRelation = `Sensitivity consideration matching "${primary.preference}".`;
        }
      }

      // Concise, non-repetitive fallback explanation
      const fallbackExplanation = evidenceStatus === 'SUPPORTED'
        ? `${ing.name}${geminiIng.role ? ` (${geminiIng.role})` : ''} is present on the label with supporting reference coverage.`
        : `${ing.name} is listed on the product label; published reference coverage is limited.`;

      return {
        name: ing.name,
        originalText: ing.originalText || ing.name,
        role: geminiIng.role || null,
        explanation: geminiIng.explanation || fallbackExplanation,
        benefits: geminiIng.benefits || null,
        concerns: geminiIng.concerns || null,
        preference_relation: prefRelation,
        evidenceStatus,
        evidenceIds: cleanIds,
        preferenceFlags: prefFlags,
        uncertainties
      };
    });

    // 4. Personalized Insights: merge deterministic matches into insights
    const insights = Array.isArray(raw.personalized_insights) ? [...raw.personalized_insights] : [];
    const insightPreferences = new Set(insights.map(i => (i.matched_preference || '').toLowerCase()));

    for (const match of deterministicMatches) {
      if (!insightPreferences.has(match.preference.toLowerCase())) {
        insights.unshift({
          type: 'WARNING',
          matched_preference: match.preference,
          message: `Ingredient "${match.ingredient}" was detected on label, conflicting with your preference "${match.preference}".`
        });
        insightPreferences.add(match.preference.toLowerCase());
      }
    }

    // 5. Calculate analysis quality / completeness indicator
    const ocrScore = extraction.extractionMetadata.extractionConfidenceScore || 75;
    const supportedCount = finalAllIngredients.filter(i => i.evidenceStatus === 'SUPPORTED').length;
    const coverageRatio = finalAllIngredients.length > 0 ? (supportedCount / finalAllIngredients.length) : 0;
    const evidenceScore = Math.round(coverageRatio * 100);
    const detectionScore = (extraction.product.name ? 10 : 0) + (extraction.product.category !== 'unknown' ? 10 : 0);

    const calculatedConfidence = Math.min(100, Math.max(10, Math.round(
      (ocrScore * 0.40) + (evidenceScore * 0.40) + (detectionScore)
    )));

    // 6. Uncertainty declaration (consumer-friendly)
    let uncertainty = (raw.uncertainty_declaration || '').trim();
    if (!uncertainty) {
      const parts = [];
      if (extraction.extractionMetadata.lowConfidence) {
        parts.push('Some parts of the product label photo were slightly unclear, which may affect ingredient reading.');
      }
      if (supportedCount < finalAllIngredients.length) {
        parts.push(`${finalAllIngredients.length - supportedCount} ingredients have limited published reference data in our library.`);
      }
      uncertainty = parts.join(' ') || 'Based on available published safety guidelines and the product label.';
    }

    // 7. Personalized Assessment (top-level product suitability verdict)
    const rawAssess = raw.personalized_assessment || {};
    const hasCriticalConflict = deterministicMatches.some(
      m => m.matchType === 'allergy' || m.matchType === 'avoidance'
    );
    const hasWarningConflict = insights.some(i => i.type === 'WARNING') || deterministicMatches.length > 0;

    let finalStatus = 'GENERAL';
    if (!hasRelevantPrefs) {
      // Never claim personalization when no relevant preferences were configured
      finalStatus = 'GENERAL';
    } else if (hasCriticalConflict) {
      // Confirmed allergy or explicit avoidance conflicts cannot be overridden by AI benefits
      finalStatus = 'NOT_RECOMMENDED';
    } else if (hasWarningConflict) {
      finalStatus = rawAssess.alignment_status === 'NOT_RECOMMENDED' ? 'NOT_RECOMMENDED' : 'CAUTION';
    } else if (['ALIGNED', 'CAUTION', 'NOT_RECOMMENDED'].includes(rawAssess.alignment_status)) {
      finalStatus = rawAssess.alignment_status;
    } else {
      finalStatus = 'ALIGNED';
    }

    const fallbackHeadline = !hasRelevantPrefs
      ? 'General assessment — no relevant preferences set'
      : finalStatus === 'NOT_RECOMMENDED'
      ? `Not recommended: conflicts with ${deterministicMatches[0]?.preference || 'your avoidance/allergy profile'}`
      : finalStatus === 'CAUTION'
      ? 'Suitable with caution — review sensitivity notes below'
      : `Appears suitable for your profile (${preferencesConsideredList.slice(0, 2).join(', ')})`;

    const fallbackExplanation = !hasRelevantPrefs
      ? 'No category-relevant preferences were provided for this analysis, so this report reflects general formulation intelligence rather than a personalized verdict.'
      : (rawAssess.suitability_explanation || raw.summary || 'Review the ingredient breakdown and considerations below to see how this product fits your saved preferences.');

    const keyConsiderations = Array.isArray(rawAssess.key_considerations) ? [...rawAssess.key_considerations] : [];
    // Ensure deterministic critical matches are surfaced in key_considerations
    for (const m of deterministicMatches) {
      const note = `${m.ingredient}: ${m.reason}`;
      if (!keyConsiderations.some(k => k.toLowerCase().includes(m.ingredient.toLowerCase()))) {
        keyConsiderations.unshift(note);
      }
    }

    const personalizedAssessment = {
      alignment_status: finalStatus,
      personalization_status: hasRelevantPrefs ? 'PERSONALIZED' : 'GENERAL',
      preferences_considered: preferencesConsideredList,
      headline: (!hasRelevantPrefs && rawAssess.alignment_status !== 'GENERAL')
        ? fallbackHeadline
        : (rawAssess.headline || fallbackHeadline),
      suitability_explanation: (!hasRelevantPrefs && !rawAssess.suitability_explanation)
        ? fallbackExplanation
        : (rawAssess.suitability_explanation || fallbackExplanation),
      key_benefits: Array.isArray(rawAssess.key_benefits) ? rawAssess.key_benefits.slice(0, 4) : [],
      key_considerations: keyConsiderations.slice(0, 4)
    };

    const categoryFallbackName = {
      food: 'Unidentified Food Product',
      skincare: 'Unidentified Skincare Product',
      supplements: 'Unidentified Dietary Supplement',
      unknown: 'Unidentified Product'
    }[extraction.product.category] || 'Unidentified Product';

    return {
      product_summary: {
        product_name: extraction.product.name || categoryFallbackName,
        brand: extraction.product.brand || null,
        category: extraction.product.category,
        identity_confirmed: Boolean(extraction.product.name),
        total_ingredients: extraction.ingredients.length,
        verification_status: verifiedCitations.length > 0 ? 'LABEL_VERIFIED' : 'PARTIAL_MATCH'
      },
      personalized_assessment: personalizedAssessment,
      preferences_snapshot: relevantPrefs,
      confidence_score: calculatedConfidence,
      analysis_quality_indicator: {
        score: calculatedConfidence,
        label: calculatedConfidence >= 80 ? 'High Information Completeness' : calculatedConfidence >= 55 ? 'Moderate Information Completeness' : 'Limited Reference Coverage',
        description: 'Reflects label readability and reference source coverage, not product safety or medical certainty.'
      },
      summary: raw.summary || 'Evidence-grounded product intelligence report based on the product label and published guidelines.',
      ingredient_breakdown: {
        beneficial: cleanedBeneficial,
        sensitivities_allergens: cleanedSensitivities,
        additives_preservatives: cleanedAdditives,
        all_ingredients: finalAllIngredients
      },
      personalized_insights: insights,
      evidence_citations: verifiedCitations,
      uncertainty_declaration: uncertainty,
      disclaimer: 'PARAKH provides informational product intelligence based on available public guidelines. It is not a medical diagnosis or treatment system.'
    };
  }

  /**
   * Main entry point: Executes Phase 7 AI Analysis pipeline.
   *
   * @param {Object} params
   * @param {Object} params.extraction - Phase 4 extracted product payload
   * @param {Object} [params.preferences] - User preference overrides
   * @param {string} [params.userId] - Optional user id to fetch stored preferences
   * @param {Object} [params.options] - Service options (e.g. gemini client override for tests)
   * @returns {Promise<Object>} Formatted analysis report and metadata
   */
  async runAnalysis(params = {}) {
    const startTime = Date.now();

    // 1. Normalize and validate input
    const normalizedExtraction = this.normalizeExtractionInput(params.extraction);

    // 2. Normalize preferences & filter to category-relevant preferences
    const normalizedPrefs = await this.normalizePreferences(params.preferences, params.userId);
    const personalizationContext = this.getRelevantPreferencesForCategory(
      normalizedPrefs,
      normalizedExtraction.product.category
    );

    // 3. RAG Evidence retrieval (Phase 6 integration)
    const {
      evidenceChunks,
      canonicalList,
      canonicalMap,
      validEvidenceMap,
      ingredientCoverage
    } = await this.retrieveEvidenceForIngredients(normalizedExtraction.ingredients);

    // 4. Deterministic preference matching
    const deterministicMatches = this.findDeterministicMatches(
      normalizedExtraction.ingredients,
      personalizationContext.relevantPrefs,
      canonicalMap
    );

    // 5. Build prompt
    const promptPayload = {
      systemInstruction: promptBuilderService.buildSystemInstruction(),
      contents: promptBuilderService.buildUserPrompt({
        product: normalizedExtraction.product,
        ingredients: normalizedExtraction.ingredients,
        canonicalIngredients: canonicalList,
        evidenceChunks,
        preferences: personalizationContext.relevantPrefs,
        deterministicMatches,
        extractionMetadata: normalizedExtraction.extractionMetadata,
        auxiliary: {
          warnings: normalizedExtraction.warnings,
          claims: normalizedExtraction.claims,
          allergens: normalizedExtraction.allergens,
          nutrition: normalizedExtraction.nutrition,
          usage: normalizedExtraction.usage
        }
      })
    };

    // 6. Invoke Gemini LLM
    const geminiOptions = params.options || {};
    const rawAiOutput = await geminiService.generateAnalysis(promptPayload, geminiOptions);

    // 7. Backend citation verification and report grounding
    const groundedReport = this.verifyAndGroundAnalysis(
      rawAiOutput,
      validEvidenceMap,
      ingredientCoverage,
      deterministicMatches,
      normalizedExtraction,
      personalizationContext
    );

    const executionTimeMs = Date.now() - startTime;

    return {
      success: true,
      analysis: groundedReport,
      metadata: {
        model: geminiOptions.model || process.env.GEMINI_MODEL || geminiService.defaultModel,
        evidenceCount: groundedReport.evidence_citations.length,
        retrievedChunksCount: evidenceChunks.length,
        analyzedAt: new Date().toISOString(),
        executionTimeMs
      }
    };
  }
}

const analysisService = new AnalysisService();
module.exports = analysisService;
