/**
 * extractionService.js — Category-Aware Product & Ingredient Extraction for PARAKH
 *
 * Phase 4 Core Extraction Engine
 *
 * Objective:
 *   Convert raw OCR text stream into clean, structured, verified product information.
 *   Non-judgmental: strictly identifies label content without safety/health assessments.
 *
 * Supported Domains:
 *   - Food (FSSAI/INS additives, nutrition, allergens, serving info)
 *   - Skincare (INCI ingredients, usage, claims, warnings)
 *   - Supplements (active & other ingredients, dosage, warnings)
 *   - Unknown (fallback when category cannot be reliably determined)
 *
 * Enhanced Extraction & Validation Rules (Phase OCR-Fix):
 *   1. Strict ingredient-section identification: Requires an explicit heading (e.g.,
 *      Ingredients, Composition, INCI, Active Ingredients, Contains) to reliably isolate
 *      the ingredient block.
 *   2. Front-label vs. Back-label protection: If no reliable ingredient section exists
 *      (e.g., user photographed front marketing panel), return `ingredientsDetected: false`
 *      and an empty ingredient list instead of fabricating or misclassifying front-label text.
 *   3. Boundary enforcement: Strictly distinguish ingredient lists from product names,
 *      marketing claims, directions, benefits, net quantity, and packaging information.
 *   4. Rigorous token validation: Reject nonsensical OCR fragments, isolated character noise,
 *      random punctuation, broken words, and merged marketing sentences.
 *   5. Legitimate unfamiliar INCI preservation: Keep unknown but structurally plausible
 *      INCI/chemical names as 'unverified', never rejecting them solely because they are
 *      absent from the local seed database.
 */

// Keyword indicators for category detection
const CATEGORY_KEYWORDS = {
  food: [
    'nutrition facts', 'nutritional information', 'fssai', 'energy', 'protein',
    'carbohydrate', 'total fat', 'added sugar', 'dietary fiber', 'serving size',
    'per 100g', 'per 100ml', 'per 100 g', 'per 100 ml', 'contains added flavour',
    'allergens:', 'may contain traces of', 'lic. no.', 'net wt', 'net weight',
    'mfg date', 'exp date', 'best before', 'veg', 'non-veg'
  ],
  skincare: [
    'inci', 'aqua/water', 'water (aqua)', 'phenoxyethanol', 'glycerin',
    'niacinamide', 'hyaluronic acid', 'for external use only', 'apply to clean',
    'dermatologically tested', 'paraben free', 'sulfate free', 'serum', 'lotion',
    'cleanser', 'moisturizer', 'sunscreen', 'spf', 'facial', 'skincare',
    'manufactured by', 'cosmetic'
  ],
  supplements: [
    'supplement facts', 'dietary supplement', 'serving size:', 'servings per container',
    'active ingredients', 'other ingredients', 'daily value', '% daily value',
    'capsule', 'tablet', 'softgel', 'gummy', 'take 1 capsule', 'take 2 capsules',
    'do not exceed recommended dosage', 'nutraceutical', 'health supplement'
  ]
};

// Common canonical & verified ingredient tokens for fast confidence scoring
const COMMON_CANONICAL_SET = new Set([
  'aqua', 'water', 'aqua/water', 'water (aqua)', 'glycerin', 'glycerol', 'niacinamide',
  'propanediol', 'butylene glycol', 'propylene glycol', 'sodium hyaluronate',
  'hyaluronic acid', 'phenoxyethanol', 'ethylhexylglycerin', 'dimethicone',
  'tocopherol', 'tocopheryl acetate', 'ascorbic acid', 'panthenol', 'allantoin',
  'citric acid', 'lactic acid', 'salicylic acid', 'glycolic acid', 'xanthan gum',
  'carbomer', 'disodium edta', 'sodium hydroxide', 'potassium sorbate', 'sodium benzoate',
  'cetyl alcohol', 'stearyl alcohol', 'cetearyl alcohol', 'ceteareth-20', 'polysorbate 20',
  'polysorbate 80', 'parfum', 'fragrance', 'zinc oxide', 'titanium dioxide',
  'centella asiatica extract', 'camellia sinensis leaf extract', 'aloe barbadensis leaf juice',
  'whole wheat flour', 'wheat flour', 'palm oil', 'sugar', 'invert sugar syrup',
  'salt', 'sodium chloride', 'milk solids', 'cocoa butter', 'soy lecithin',
  'cholecalciferol', 'vitamin d3', 'vitamin c', 'vitamin e', 'gelatin', 'olive oil'
]);

/**
 * detectCategory
 * Analyzes OCR text against domain keyword dictionaries.
 * Returns 'food' | 'skincare' | 'supplements' | 'unknown'.
 */
function detectCategory(text) {
  if (!text || typeof text !== 'string') return 'unknown';

  const lowerText = text.toLowerCase();
  const scores = { food: 0, skincare: 0, supplements: 0 };

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    for (const kw of keywords) {
      if (lowerText.includes(kw)) {
        if (['nutrition facts', 'nutritional information', 'supplement facts', 'inci'].includes(kw)) {
          scores[category] += 3;
        } else {
          scores[category] += 1;
        }
      }
    }
  }

  let maxScore = 0;
  let bestCategory = 'unknown';

  for (const [cat, score] of Object.entries(scores)) {
    if (score > maxScore) {
      maxScore = score;
      bestCategory = cat;
    }
  }

  if (maxScore < 2) {
    return 'unknown';
  }

  return bestCategory;
}

/**
 * isCorruptedOcrIdentity
 * Detects corrupted OCR gibberish, unbalanced brackets, symbol soup, or
 * repeated-character artifacts while allowing valid uppercase, alphanumeric,
 * and scientific product/brand names (e.g. "SPF 50", "DOT & KEY", "Vitamin B3").
 */
function isCorruptedOcrIdentity(line) {
  if (!line || typeof line !== 'string') return true;
  const trimmed = line.trim();
  if (trimmed.length < 2 || trimmed.length > 70) return true;

  // Reject unbalanced parentheses or brackets (e.g. "DOT (5 KEY")
  const openParens = (trimmed.match(/\(/g) || []).length;
  const closeParens = (trimmed.match(/\)/g) || []).length;
  const openBrackets = (trimmed.match(/\[/g) || []).length;
  const closeBrackets = (trimmed.match(/\]/g) || []).length;
  if (openParens !== closeParens || openBrackets !== closeBrackets) return true;

  // Reject 3+ identical consecutive letters (e.g. "RRR", "TTT" in OCR gibberish)
  if (/([a-zA-Z])\1\1/.test(trimmed)) return true;

  // Reject 6+ consecutive consonants (e.g. "LTATCAT" / "RRFTAR")
  if (/[bcdfghjklmnpqrstvwxyzBCDFGHJKLMNPQRSTVWXYZ]{6,}/.test(trimmed)) return true;

  const words = trimmed.split(/\s+/).filter(Boolean);
  // Reject giant unspaced alphabetic tokens (>= 22 chars) typical of merged OCR noise
  if (words.some(w => /^[a-zA-Z]{22,}$/.test(w))) return true;

  // Reject lines dominated by non-letter noise or isolated single-digit/symbol glitches
  const letters = (trimmed.match(/[a-zA-Z]/g) || []).length;
  if (letters < 2 || letters / trimmed.length < 0.45) return true;

  return false;
}

/**
 * scoreIdentityCandidate
 * Scores a product name or brand candidate from an extraction result so
 * mergeExtractions picks the most credible candidate regardless of image order.
 */
function scoreIdentityCandidate(candidate, ext, isBrand = false) {
  if (!candidate || isCorruptedOcrIdentity(candidate)) return -1;

  const meta = ext?.extractionMetadata || {};
  const ocrConf = typeof meta.ocrConfidence === 'number' ? meta.ocrConfidence : 65;
  let score = ocrConf;

  const words = candidate.trim().split(/\s+/).filter(Boolean);
  // Prefer concise, natural-length titles/brands
  if (isBrand) {
    if (words.length >= 1 && words.length <= 4 && candidate.length <= 35) score += 20;
    if (/\b(pvt|ltd|llp|inc|corp|labs?|pharma|cosmetics\s+co)\b/i.test(candidate)) score -= 25;
  } else {
    if (words.length >= 2 && words.length <= 8) score += 15;
    if (candidate.length >= 4 && candidate.length <= 45) score += 10;
  }

  // Front-label / non-ingredient-dense images are stronger sources for product identity
  const ingCount = Array.isArray(ext?.ingredients) ? ext.ingredients.length : 0;
  if (!meta.ingredientsFoundHeader && ingCount === 0) {
    score += 20;
  }

  // Penalize isolated digits inside word-like titles unless part of a known pattern like SPF 50, B3, 10%, 24H
  if (/\s\d\s/.test(candidate) && !/\b(spf|vit|vitamin|step|no|phase|type|factor)\s+\d/i.test(candidate)) {
    score -= 20;
  }

  return score;
}

/**
 * extractBrandAndName
 * Identifies likely product name and brand from top lines of OCR text before ingredients.
 * Strictly filters out usage instructions, directions, addresses, manufacturer lines,
 * packaging noise, and corrupted OCR strings.
 */
function extractBrandAndName(text, category) {
  if (!text) return { name: null, brand: null };

  const lines = text
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l.length > 0);

  let brand = null;
  let name = null;

  const USAGE_OR_ADDRESS_RE = /\b(apply|massage|rinse|wash|lather|take\s+\d+|shake\s+well|use\s+(?:daily|twice|once|morning|evening|night)|avoid\s+contact|discontinue|patch\s+test|keep\s+out\s+of\s+reach|consume|dosage|how\s+to\s+use|directions?|for\s+external\s+use|store\s+in|keep\s+in\s+a\s+cool|gently|liberally|evenly|affected\s+area|face\s+and\s+neck|wet\s+skin|damp\s+skin|follow\s+with|manufactured|mfd\.?\s*by|marketed|distributed|imported|packed\s+by|customer\s+care|toll\s+free|helpline|feedback|email|www\.|https?:|plot\s+no|industrial\s+area|pin\s*code|lic\.?\s*no|not\s+suitable|suitable\s+for|dermatologically\s+tested|clinically\s+proven|100%\s*safe|caution|warning|made\s+in|net\s*weight|net\s*vol|net\s*qty|mrp|batch|use\s+before|best\s+before|paraben\s*free|sulfate\s*free|fragrance\s*free)\b/i;

  const isLikelySentenceOrNoise = (line) => {
    if (!line || line.length < 3 || line.length > 65) return true;
    if (isCorruptedOcrIdentity(line)) return true;
    if (USAGE_OR_ADDRESS_RE.test(line)) return true;
    if (/^(mfg|exp|batch|net wt|net vol|lic|fssai|bar code|~~|\*|to use|for best|in case of|contains|may contain)/i.test(line)) return true;
    if (/[@]/.test(line)) return true;
    const commaCount = (line.match(/,/g) || []).length;
    const wordCount = line.split(/\s+/).length;
    if (commaCount >= 2 || (/\.$/.test(line) && wordCount >= 6)) return true;
    return false;
  };

  // Search for explicit Brand: or Product: labels (do NOT treat manufacturer "Mfd by" as consumer brand)
  for (const line of lines) {
    const brandMatch = line.match(/^(?:brand|brand name|marketed by)\s*[:\-]\s*(.+)$/i);
    if (brandMatch && brandMatch[1]) {
      const candidate = brandMatch[1].split(',')[0].trim();
      if (
        candidate.length >= 2 &&
        candidate.length <= 45 &&
        !USAGE_OR_ADDRESS_RE.test(candidate) &&
        !isCorruptedOcrIdentity(candidate)
      ) {
        brand = candidate;
      }
    }

    const nameMatch = line.match(/^(?:product|product name|item)\s*[:\-]\s*(.+)$/i);
    if (nameMatch && nameMatch[1]) {
      const candidate = nameMatch[1].trim();
      if (!isLikelySentenceOrNoise(candidate)) {
        name = candidate;
      }
    }
  }

  // If not explicitly labeled, check lines before the ingredient header
  if (!name || !brand) {
    const headerRegex = /(?:ingredients|inci|active ingredients|supplement facts|nutrition facts|composition)\s*[:\-–—]?/i;
    let headerLineIndex = lines.findIndex(l => headerRegex.test(l));
    if (headerLineIndex === -1) headerLineIndex = Math.min(lines.length, 6);

    const topLines = lines.slice(0, headerLineIndex).filter(l => !isLikelySentenceOrNoise(l));

    if (topLines.length > 0) {
      // Look for line with registered/trademark symbols ® or ™ for brand
      for (const line of topLines) {
        if (!brand && /[®™]/.test(line)) {
          const cleaned = line.replace(/[®™]/g, '').trim();
          if (!isCorruptedOcrIdentity(cleaned)) {
            brand = cleaned;
          }
        }
      }

      // Filter non-brand candidate lines for product name
      const nonBrandLines = topLines.filter(l => {
        const cleanedLine = l.replace(/[®™]/g, '').trim();
        return (!brand || cleanedLine !== brand) && !isLikelySentenceOrNoise(cleanedLine);
      });

      if (!name && nonBrandLines.length > 0) {
        const candidate = nonBrandLines[0];
        if (candidate.length >= 3 && candidate.length <= 65 && !/ingredients/i.test(candidate)) {
          name = candidate;
        }
      }

      // Second line as brand if brand still missing
      if (!brand && nonBrandLines.length > 1) {
        const candidateBrand = nonBrandLines[1];
        if (candidateBrand !== name && candidateBrand.length >= 2 && candidateBrand.length <= 40 && !isCorruptedOcrIdentity(candidateBrand)) {
          brand = candidateBrand;
        }
      }
    }
  }

  // Clean trailing punctuation or noise symbols
  if (name) name = name.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9.\- %&+()]+$/g, '').trim() || null;
  if (brand) brand = brand.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9.\- &]+$/g, '').trim() || null;

  if (name && isCorruptedOcrIdentity(name)) name = null;
  if (brand && isCorruptedOcrIdentity(brand)) brand = null;

  return { name, brand };
}

/**
 * splitIngredientsHonoringParentheses
 * Splits ingredient text by delimiters (commas, semicolons, bullets) while preserving nested parentheses.
 * e.g., "Water, Emulsifier (INS 471, INS 322), Niacinamide" -> 3 items.
 */
function splitIngredientsHonoringParentheses(text) {
  if (!text) return [];

  const items = [];
  let currentToken = '';
  let parenDepth = 0;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (char === '(' || char === '[' || char === '{') {
      parenDepth++;
      currentToken += char;
    } else if (char === ')' || char === ']' || char === '}') {
      if (parenDepth > 0) parenDepth--;
      currentToken += char;
    } else if ((char === ',' || char === ';' || char === '•' || char === '·' || char === '|') && parenDepth === 0) {
      if (currentToken.trim().length > 0) {
        items.push(currentToken.trim());
      }
      currentToken = '';
    } else {
      currentToken += char;
    }
  }

  if (currentToken.trim().length > 0) {
    items.push(currentToken.trim());
  }

  return items;
}

/**
 * cleanIngredientString
 * Standardizes formatting without altering chemical or medical identity.
 */
function cleanIngredientString(raw) {
  if (!raw) return '';

  let cleaned = raw
    // Remove leading/trailing bullet points, numbers, dashes, quotes, slashes
    .replace(/^[\s•·\-*–—\d.+):"'\\]+/, '')
    .replace(/[\s•·\-*–—:"'\\]+$/, '')
    // Replace multiple spaces/newlines with single space
    .replace(/\s+/g, ' ')
    // Remove stray quotes and backslashes
    .replace(/["'\\]/g, '')
    // Remove leading/trailing [and] connector artifacts from split tokens
    .replace(/^(?:\[and\]|\(and\)|and)\s+/i, '')
    .replace(/\s+(?:\[and\]|\(and\)|and)$/i, '')
    // Remove trailing periods if not part of percentage/E-number
    .replace(/(?<!\d|\b[a-zA-Z])\.$/, '')
    .trim();

  if (cleaned.length > 0) {
    cleaned = cleaned
      .split(' ')
      .map((word, idx) => {
        const bareWord = word.replace(/^[([{]/, '').replace(/[ aspect)]*$/, '');
        // Don't modify E-numbers, INS codes, numbers, or short chemical symbols (e.g. INS 471, E102, pH, EDTA)
        if (/^(?:INS|E\d+|EDTA|PEG\d*|PPG\d*|pH|\d+%|\d+\([a-z0-9]+\)?)$/i.test(bareWord)) {
          return word.replace(/\bINS\b/gi, 'INS').replace(/\bE(\d+)\b/gi, 'E$1');
        }
        if (word.length === 1 && idx > 0) return word.toLowerCase();

        // Preserve parenthetical case like INS 503(ii) or (ii)
        if (/\([a-z0-9]+\)/i.test(word)) {
          return word.replace(/\bINS\b/gi, 'INS');
        }

        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      })
      .join(' ');

    cleaned = cleaned
      .replace(/\bins\b/gi, 'INS')
      .replace(/\be(\d+)\b/gi, 'E$1')
      .replace(/\((i+)\)/g, '($1)');
  }

  return cleaned;
}

// ─────────────────────────────────────────────────────────────────────────────
// INGREDIENT VALIDATION & NONSENSE REJECTION (Phase OCR-Fix)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Marketing words that must NEVER appear as ingredients.
 * If a token contains these, it is a marketing phrase or merged sentence, not an ingredient.
 */
const MARKETING_TERMS_REGEX = /\b(barrier\s*repair|barrierrepair|restores?|boosts?|hydrates?|hydrating|glow|radiance|brightening|whitening|anti-aging|antiaging|clinically\s*proven|dermatologically\s*tested|dermatologist\s*tested|suitable\s*for|designed\s*for|free\s*from|paraben-?free|sulfate-?free|cruelty-?free|100%\s*vegan|organic\s*certified|net\s*wt|net\s*vol|fl\s*oz|shake\s*well|how\s*to\s*use|apply\s*to|massage\s*gently)\b/i;

/**
 * Check if a candidate is valid ingredient syntax.
 * Rejects nonsensical OCR noise, broken fragments, and merged marketing phrases.
 */
function validateIngredient(candidate, rawToken = '') {
  if (!candidate || typeof candidate !== 'string') return false;

  const trimmed = candidate.trim();
  const raw = (rawToken || candidate).trim();

  // 1. Raw token corruption: reject if raw contains backslashes, quotes, or severe symbols
  if (/[\\"`~^]/.test(raw)) return false;

  // 2. Minimum character length: Real ingredients have >= 3 chars (e.g. "Tea", "BHA", "BHT", "PEG", "Soy", "Oat")
  // Standing alone "O", "a", "IIy O", "A \"ur", "Ss" are immediately rejected.
  if (trimmed.length < 3) return false;

  // 3. Reject obvious marketing phrases and merged claims
  if (MARKETING_TERMS_REGEX.test(trimmed) || MARKETING_TERMS_REGEX.test(raw)) return false;

  // 4. Reject tokens containing backslashes, unclosed quotes, or severe punctuation corruption
  if (/[\\"`~^]/.test(trimmed)) return false;
  if (/\/[^a-zA-Z0-9\s]/.test(trimmed) || /[^a-zA-Z0-9\s]\//.test(trimmed)) return false; // e.g., Ceramides/&
  if (/\/\s*&|&\s*\//.test(trimmed) || /\/\s*&|&\s*\//.test(raw)) return false;

  // 5. Standalone single-letter words check (e.g. "Iiy O", "A ur", "X y")
  // Legitimate single-letter words only follow "Vitamin" (e.g. "Vitamin A", "Vitamin C", "Vitamin D", "Vitamin E", "Vitamin K")
  // Also allow single letters that are part of ceramide/lipid notation: "Ceramide 1, 2,3,4,6II"
  const words = trimmed.split(/\s+/);
  for (let i = 0; i < words.length; i++) {
    const w = words[i].replace(/^[([{]/, '').replace(/[)\]}.,]$/, '');
    if (w.length === 1 && !/\d/.test(w)) {
      const prev = i > 0 ? words[i - 1].toLowerCase() : '';
      const next = i < words.length - 1 ? words[i + 1] : '';
      // Allow: Vitamin X, Roman numeral context (I, II, V), or followed by digit
      if (prev !== 'vitamin' && !/^[ivxlcdm]+$/i.test(w) && !/^\d/.test(next)) {
        return false;
      }
    }
  }

  // 6. Suspicious 2-letter words check (e.g. "Ur", "Ss", "Ee")
  // Allowed 2-letter words: recognized prepositions, Roman numerals, or chemical element abbreviations
  const ALLOWED_2_LETTER = new Set(['as', 'in', 'of', 'to', 'by', 'or', 'ci', 'zn', 'ca', 'mg', 'fe', 'cu', 'ph', 'k2', 'd3', 'b3', 'b6', 'b1', 'b2', 'b5', 'b9', 'b7', 'b8', 'b4', 'no', 'ii', 'iv', 'vi', 'xi']);
  for (const word of words) {
    const bare = word.replace(/^[([{]/, '').replace(/[)\]},.]$/, '').toLowerCase();
    if (bare.length === 2 && !ALLOWED_2_LETTER.has(bare) && !/\d/.test(bare)) {
      return false; // e.g. "Ur", "Ss", "Ee", "Aa"
    }
  }

  // 7. Reject repeated character / OCR stutter noise (e.g. "Ss Cee Ecac Ect Aace Rrl...")
  // The pattern \b([A-Za-z]{1,2})\s+\1\b matches "Ss Ss" or "Cc Cc" but NOT normal INCI names.
  // We only reject if the SHORT repeating pattern covers the WHOLE token (pure noise).
  if (/^[A-Za-z]{1,2}(\s+[A-Za-z]{1,3}){2,}$/.test(trimmed)) return false; // e.g. "Ss Cee Ecac Ect"
  if (/^([A-Z])\1[a-z]/i.test(raw)) return false; // Repeated opening letters like IIy
  // Avoid false-positive on "Lysate filtrate", "Ferment filtrate", etc. — only reject if
  // the entire string is 1–2 letter repeating groups
  const isShortRepeat = /^([A-Za-z]{1,2})\s+\1\b/.test(trimmed) && trimmed.split(/\s+/).length <= 3;
  if (isShortRepeat) return false;

  // 8. Reject tokens with insufficient vowels (random consonant soup like "Rrl", "BCDF")
  const isAcronym = /^(EDTA|PEG|PPG|SLS|SLES|BHT|BHA|PVP|MICA|INS|CI|\d+)\b/i.test(trimmed);
  const vowels = trimmed.match(/[aeiouyAEIOUY]/g);
  if (!isAcronym && (!vowels || vowels.length === 0)) {
    return false;
  }

  // 9. Reject tokens where special characters/numbers outweigh alphabetic characters.
  // For compound [and] names, brackets and numbers are part of valid INCI notation,
  // so apply the ratio check only on the alphabetic + space portion.
  const alphaAndSpace = (trimmed.match(/[a-zA-Z ]/g) || []).length;
  const alphaChars = (trimmed.match(/[a-zA-Z]/g) || []).length;
  // Use alphabetic+space as the "clean" length to allow for numbers and brackets
  const effectiveLength = Math.max(alphaAndSpace, 1);
  if (alphaChars < effectiveLength * 0.4) {
    return false;
  }

  // 10. Reject excessive word count for a single ingredient
  // INCI compound notation ([and] chains) can legitimately be up to ~18 words.
  // e.g.: "Laminaria Digitata Extract [and] Hydrogenated Lecithin [and] Cetyl-PG
  //         Hydroxyethyl Palmitamide [and] Ceramide 1 2,3,4,6II [and] Cholesterol [and] 1,2-hexanediol"
  const isCompound = /\[and\]/i.test(trimmed);
  if (words.length > (isCompound ? 20 : 10)) return false;

  return true;
}

/**
 * Evaluates whether an extracted ingredient is verified in canonical DB,
 * plausible unverified INCI, or flagged for review.
 *
 * @param {string} cleanedName
 * @param {number} itemConfidence
 * @returns {'verified' | 'unverified' | 'flagged'}
 */
function classifyIngredientStatus(cleanedName, itemConfidence) {
  const lower = cleanedName.toLowerCase();

  // 1. Direct canonical match
  if (COMMON_CANONICAL_SET.has(lower)) {
    return 'verified';
  }

  // 2. Standard INCI pattern suffixes
  const hasInciSuffix = /(?:extract|oil|butter|wax|acid|alcohol|glycol|oxide|chloride|sulfate|carbonate|phosphate|stearate|palmitate|myristate|ferment|filtrate|hydrolate|peptide|protein|polymer|copolymer|dimethicone|siloxane|ceramide|water|aqua|flower|leaf|root|seed|bark|juice|gum)\b/i.test(cleanedName);
  const hasInsCode = /\b(?:INS\s*\d+|E\d+)\b/i.test(cleanedName);

  if (hasInciSuffix || hasInsCode) {
    return itemConfidence >= 60 ? 'verified' : 'unverified';
  }

  // 3. If confidence is low or structure is atypical, mark as flagged
  if (itemConfidence < 50) {
    return 'flagged';
  }

  // 4. Default: unverified but plausible (valid chemical/botanical without local canonical entry)
  return 'unverified';
}

// ─────────────────────────────────────────────────────────────────────────────
// INGREDIENT SECTION DETECTION (Front vs Back Label Protection)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Regex matching explicit ingredient header declarations on product labels.
 * Handles:
 *   - "Ingredients:", "INGREDIENTS", "Ingredients :"
 *   - "INCI Ingredients:", "INCI List:", "INCI Name(s):", "INCI:"
 *   - "Active Ingredients:", "Inactive Ingredients:", "Other Ingredients:", "Key Ingredients:"
 *   - "Composition:", "Active Composition:"
 *   - "Contains:" (when followed by ingredient listing)
 *   - Common OCR substitutions: "1ngredients:", "1NCI"
 */
const INGREDIENT_HEADER_REGEX = /(?:(?:^|\r?\n|\.\s+)\s*(?:INCI\s+(?:Ingredients?|Names?|List)?|Active\s+Ingredients?|Inactive\s+Ingredients?|Other\s+Ingredients?|Key\s+Ingredients?|Medicinal\s+Ingredients?|Non-medicinal\s+Ingredients?|Ingredients?|Composition|1ngred1ents?)\s*[:\-–—]|(?:\r?\n|^)\s*(?:INGREDIENTS|COMPOSITION|INCI)\s*(?:\r?\n|[:\-–—])|\b(?:Ingredients?|Composition|INCI)\s*[:\-–—])/i;

/**
 * Regex matching section headers where ingredient lists terminate (stop boundaries).
 */
const INGREDIENT_FOOTER_REGEX = /(?:(?:\r?\n|^|(?<=\.)\s+)\s*(?:Contains\s*[:\-–—]|Allergens?\s*[:\-–—]|Allergen\s*Information|Nutrition\s*Facts|Nutritional\s*Information|Nutrition\s*Info|Directions|How\s*to\s*use|Suggested\s*use|Usage|Dosage|Caution|Warning|Warnings|Precautions|Storage|Store\s*(?:in|below|at)|Mfg\s*by|Mfd\s*by|Manufactured\s*by|Marketed\s*by|Imported\s*by|Batch\s*(?:no|#)?|Pkd|Mfd|Expiry|Exp\s*date|Best\s*before|Net\s*wt|Net\s*vol|Net\s*qty|Lic\.?\s*no|FSSAI\s*(?:lic)?|Customer\s*care|Made\s*in|Product\s*of|Claims|Benefits)\s*[:\-–—]?)/i;

/**
 * isolateIngredientSection
 *
 * Reliably extracts the raw ingredient list block from OCR text.
 * Strictly requires an explicit ingredient header OR an unmistakable multi-ingredient block.
 * Never defaults to treating the entire OCR text as ingredients.
 *
 * @param {string} text - Raw OCR text
 * @returns {{ block: string, isComplete: boolean, foundHeader: boolean }}
 */
function isolateIngredientSection(text) {
  if (!text || typeof text !== 'string') {
    return { block: '', isComplete: false, foundHeader: false };
  }

  const headerMatch = text.match(INGREDIENT_HEADER_REGEX);

  let block = '';
  let foundHeader = false;

  if (headerMatch) {
    foundHeader = true;
    const startIndex = headerMatch.index + headerMatch[0].length;
    block = text.slice(startIndex);

    // Stop at footer / label boundary
    const footerMatch = block.match(INGREDIENT_FOOTER_REGEX);
    let isComplete = true;

    if (footerMatch) {
      block = block.slice(0, footerMatch.index);
    } else {
      const trimmed = block.trim();
      if (trimmed.length > 0 && !/[.!\u2022]$/.test(trimmed)) {
        isComplete = false;
      }
    }

    return { block: block.trim(), isComplete, foundHeader: true };
  }

  // ── FALLBACK: ONLY if NO explicit header exists ──
  // Check if there is an unmistakable contiguous comma-separated list of recognized ingredients.
  // A section qualifies without a header ONLY IF:
  //   1. It has at least 4 comma-separated tokens.
  //   2. At least 3 of those tokens match common canonical ingredients or standard INCI patterns.
  //   3. It does NOT contain marketing claims or product names.
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
  for (const line of lines) {
    if (MARKETING_TERMS_REGEX.test(line)) continue;

    const commaCount = (line.match(/,/g) || []).length;
    if (commaCount >= 3) {
      const tokens = line.split(',').map(t => t.trim()).filter(t => t.length > 2);
      const recognizedCount = tokens.filter(t => {
        const lower = t.toLowerCase();
        return COMMON_CANONICAL_SET.has(lower) ||
          /(?:extract|oil|butter|acid|glycol|water|aqua|glycerin|phenoxyethanol|sodium)\b/i.test(t);
      }).length;

      // If at least 3 recognizable ingredients are in this single line, accept it
      if (recognizedCount >= 3) {
        return { block: line, isComplete: true, foundHeader: false };
      }
    }
  }

  // No explicit header and no unmistakable ingredient block found -> Return EMPTY
  return { block: '', isComplete: false, foundHeader: false };
}

/**
 * parseIngredients
 * Processes raw OCR text into structured ingredient entries.
 *
 * @param {string} text
 * @param {number} ocrConfidence
 * @returns {Object}
 */
function parseIngredients(text, ocrConfidence) {
  const { block, isComplete, foundHeader } = isolateIngredientSection(text);

  // If no ingredient block was detected (e.g. front-label marketing photo)
  if (!block) {
    return {
      list: [],
      isComplete: false,
      foundHeader: false,
      status: 'ingredients_not_detected',
      uncertainty: 'No ingredient list or composition header was detected on this label. The scanned image appears to be the front product display or marketing copy. Please scan the label section containing "Ingredients:" or "Composition:".',
      rejectedCount: 0
    };
  }

  // Merge soft-hyphenated lines (e.g. "Phenoxy-\nethanol" -> "Phenoxyethanol")
  // Also normalize OCR bracket-and variants: land] / {and) / [and) / (and] -> [and]
  const normalizedBlock = block
    .replace(/(\w+)-\s*\r?\n\s*(\w+)/g, '$1$2')   // rejoin hyphenated line breaks
    .replace(/\r?\n/g, ' ')                          // flatten remaining newlines
    // ── Normalize all OCR "[and]" bracket variants ──────────────────────────
    .replace(/\bland\]/gi, '[and]')                  // OCR misread: 'l' for '['
    .replace(/\bland\)/gi, '[and]')                  // OCR misread: 'l' for '[', ')' for ']'
    .replace(/\{and\)/gi, '[and]')                   // OCR misread: '{' for '[', ')' for ']'
    .replace(/\[and\)/gi, '[and]')                   // mismatched closing bracket
    .replace(/\(and\]/gi, '[and]')                   // mismatched opening bracket
    .replace(/\(and\)/gi, '[and]')                   // parenthesised variant
    // ── Fix OCR-corrupted botanical common-name brackets ────────────────────
    // "[Olivel" → "[Olive]"  |  "LJojobal" → "[Jojoba]"
    .replace(/\bL([A-Z][a-z]+)\b(?!\])/g, '[$1]')   // LJojoba -> [Jojoba]
    .replace(/\[([A-Za-z]+)l\]/g, '[$1]')            // [Olivel] -> [Olive]
    .replace(/\[([A-Za-z]+)l\b(?!\])/g, '[$1] ')    // [Olivel  -> [Olive]_
    // ── Ceramide compound notation ───────────────────────────────────────────
    // "Ceramide 1, 2,3,4,6II" uses commas inside the ceramide list which confuse
    // the comma-based ingredient splitter.  Collapse to: "Ceramide 1/2/3/4/6II".
    .replace(/\bCeramide\s+([0-9,.\sI|l/\\-]+?)(?=\s*\[and\]|\s*\(and\)|\s*,\s*[A-Z]|\s*$)/gi, (m, nums) => {
      const collapsed = nums.replace(/[|]/g, 'I').replace(/[\s,\.]+/g, '/').replace(/\/+$/, '');
      return 'Ceramide ' + collapsed;
    })
    // ── Protect chemical diols with commas from splitting ────────────────────
    // e.g. "1,2-hexanediol" -> "1.2-hexanediol" so comma splitter doesn't break it
    .replace(/(\d+)\s*,\s*(\d+)-(hexanediol|propanediol|pentanediol|butanediol|octanediol)/gi, '$1.$2-$3')
    // ── Close any unclosed square bracket before a comma ────────────────────
    // Prevents unclosed brackets from eating subsequent comma-separated tokens.
    .replace(/\[([^\]]{1,40}),/g, (m, inner) => {
      if (!inner.includes('[') && inner.trim().length > 0) {
        return '[' + inner + '],';
      }
      return m;
    })
    // ── Strip trailing non-ingredient suffixes ───────────────────────────────
    // "Ethylhexylglycerin. FOR EXTERNAL USE ONLY." — strip the footer suffix
    .replace(/\.\s+FOR\s+EXTERNAL\s+USE\s+ONLY\.?.*$/i, '.')
    .replace(/\.\s+STORE\s+IN.*$/i, '.');

  // ── COMPOUND INGREDIENT EXPANSION ────────────────────────────────────────
  // Product labels use "[and]" compound notation to describe multi-ingredient
  // complexes sold as one INCI entry (e.g. "Cetearyl Olivate [and] Sorbitan Olivate").
  // These are listed as one comma-delimited token containing "[and]" connectors.
  // We PRESERVE the full compound as one ingredient entry (matches regulatory
  // labelling convention) rather than splitting them, since they represent one
  // standardised INCI complex.  The word-count limit is relaxed accordingly.

  const rawTokens = splitIngredientsHonoringParentheses(normalizedBlock);

  const validatedIngredients = [];
  const rejectedTokens = [];

  for (let idx = 0; idx < rawTokens.length; idx++) {
    const rawToken = rawTokens[idx];
    const cleaned = cleanIngredientString(rawToken);

    // Skip empty or pure noise
    if (cleaned.length < 2 || /^[^a-zA-Z0-9]+$/.test(cleaned)) {
      continue;
    }

    // Skip packaging and metadata artifacts
    if (/^(mfg|exp|batch|fssai|lic|net\s*wt|net\s*vol|price|rs\.|mrp|store\s*in|best\s*before)/i.test(cleaned)) {
      continue;
    }

    // Run strict ingredient validation
    if (!validateIngredient(cleaned, rawToken)) {
      rejectedTokens.push(cleaned);
      continue;
    }

    // Calculate individual confidence
    let itemConfidence = ocrConfidence || 75;
    if (/[^a-zA-Z0-9 ()\-.,/]/g.test(rawToken)) {
      itemConfidence = Math.max(30, itemConfidence - 15);
    }

    // Classify verification status
    const status = classifyIngredientStatus(cleaned, itemConfidence);

    validatedIngredients.push({
      name: cleaned,
      originalText: rawToken.trim(),
      extractionConfidence: Math.round(itemConfidence),
      status, // 'verified' | 'unverified' | 'flagged'
      position: validatedIngredients.length + 1
    });
  }

  // If validation rejected all tokens or only 1 questionable token survived without a header
  if (validatedIngredients.length === 0 || (!foundHeader && validatedIngredients.length < 2)) {
    return {
      list: [],
      isComplete: false,
      foundHeader,
      status: 'ingredients_not_detected',
      uncertainty: 'No plausible ingredient list could be verified from the extracted text.',
      rejectedCount: rejectedTokens.length
    };
  }

  const uncertainties = [];
  if (rejectedTokens.length > 0) {
    uncertainties.push(`${rejectedTokens.length} misread token(s) or marketing phrases were filtered out.`);
  }
  if (!foundHeader) {
    uncertainties.push('Ingredient list extracted without an explicit "Ingredients:" header — please review carefully.');
  }

  return {
    list: validatedIngredients,
    isComplete,
    foundHeader,
    status: 'detected',
    uncertainty: uncertainties.length > 0 ? uncertainties.join(' ') : undefined,
    rejectedCount: rejectedTokens.length
  };
}

/**
 * parseAuxiliaryFields
 * Extracts warnings, claims, usage, nutrition, allergens from label text.
 */
function parseAuxiliaryFields(text, category) {
  const warnings = [];
  const claims = [];
  const usage = [];
  const nutrition = [];
  const allergens = [];

  if (!text) {
    return { warnings, claims, usage, nutrition, allergens };
  }

  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);

  const warningRegex = /(?:warning|caution|for external use|avoid contact with eyes|keep out of reach|consult (?:your )?doctor|discontinue use|not for medicinal use)/i;
  const claimRegex = /(?:paraben[- ]free|sulfate[- ]free|dermatologically tested|100% natural|organic|vegan|cruelty[- ]free|non-comedogenic|sugar free|no added sugar|gluten[- ]free|clinically proven|hypoallergenic)/i;
  const usageRegex = /(?:directions|how to use|usage|suggested use|dosage|take \d)/i;
  const allergenRegex = /(?:contains|allergens?|may contain traces of)\s*[:\-]?\s*(milk|soy|wheat|gluten|peanuts|tree nuts|eggs|fish|crustaceans|sesame)/i;

  let inUsageSection = false;

  for (const line of lines) {
    if (warningRegex.test(line)) {
      warnings.push(line);
    }

    const claimMatches = line.match(new RegExp(claimRegex.source, 'gi'));
    if (claimMatches) {
      for (const match of claimMatches) {
        if (!claims.includes(match)) {
          claims.push(match.charAt(0).toUpperCase() + match.slice(1).toLowerCase());
        }
      }
    }

    if (usageRegex.test(line)) {
      usage.push(line);
      inUsageSection = true;
    } else if (inUsageSection && line.length < 100 && !/ingredients|nutrition|warning/i.test(line)) {
      usage.push(line);
      if (usage.length >= 3) inUsageSection = false;
    }

    if (category === 'food') {
      if (/(?:energy|protein|carbohydrate|total fat|sodium|added sugar|sugar|dietary fiber|kcal|g|mg)/i.test(line) && /\d/.test(line)) {
        if (!nutrition.includes(line)) nutrition.push(line);
      }
      if (allergenRegex.test(line)) {
        if (!allergens.includes(line)) allergens.push(line);
      }
    }
  }

  return { warnings, claims, usage, nutrition, allergens };
}

/**
 * calculateExtractionConfidence
 * Computes an empirical completeness and reliability score.
 */
function calculateExtractionConfidence(ocrConfidence, productName, brand, category, ingredientsResult) {
  let score = typeof ocrConfidence === 'number' ? ocrConfidence : 70;
  const uncertainties = [];

  if (productName) {
    score += 15;
  } else {
    uncertainties.push('Product name could not be identified with certainty from OCR text.');
  }

  if (brand) {
    score += 10;
  } else {
    uncertainties.push('Brand name was not explicitly identified.');
  }

  if (category && category !== 'unknown') {
    score += 15;
  } else {
    uncertainties.push('Product category is unclassified / unknown.');
  }

  if (ingredientsResult.list.length > 0) {
    score += 30;
  } else {
    score -= 30;
    uncertainties.push('No distinct ingredients were detected in the OCR text.');
  }

  if (ingredientsResult.foundHeader) {
    score += 10;
  } else if (ingredientsResult.list.length > 0) {
    uncertainties.push('Ingredient list was extracted without an explicit "Ingredients:" header label.');
  }

  if (ingredientsResult.isComplete) {
    score += 10;
  } else if (ingredientsResult.list.length > 0) {
    uncertainties.push('Ingredient list appears truncated or incomplete at the end of the text.');
  }

  if (ingredientsResult.uncertainty) {
    uncertainties.push(ingredientsResult.uncertainty);
  }

  if (ocrConfidence < 60) {
    score -= 25;
    uncertainties.push('OCR character confidence was low (< 60%). Extracted names may contain typos.');
    score = Math.min(score, ocrConfidence + 20);
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));

  return {
    confidenceScore: finalScore,
    uncertainties
  };
}

/**
 * extractProductAndIngredients
 * Main Phase 4 entry point.
 *
 * @param {Object} ocrInput — Object from Phase 3 OCR (or raw text string)
 * @returns {Object} Structured Product Payload
 */
function extractProductAndIngredients(ocrInput) {
  let rawText = '';
  let ocrConfidence = 75;
  let lowOcrConfidence = false;
  let psm = null;

  if (typeof ocrInput === 'string') {
    rawText = ocrInput;
  } else if (ocrInput && typeof ocrInput === 'object') {
    rawText = ocrInput.rawText || '';
    ocrConfidence = typeof ocrInput.avgConfidence === 'number' ? ocrInput.avgConfidence : 75;
    lowOcrConfidence = Boolean(ocrInput.lowConfidence);
    psm = ocrInput.psm || null;
  }

  const category = detectCategory(rawText);
  const { name: productName, brand } = extractBrandAndName(rawText, category);
  const ingredientsResult = parseIngredients(rawText, ocrConfidence);
  const aux = parseAuxiliaryFields(rawText, category);

  const { confidenceScore, uncertainties } = calculateExtractionConfidence(
    ocrConfidence,
    productName,
    brand,
    category,
    ingredientsResult
  );

  const ingredientsDetected = ingredientsResult.list.length > 0;

  return {
    product: {
      name: productName,
      brand: brand,
      category: category // 'food' | 'skincare' | 'supplements' | 'unknown'
    },
    ingredients: ingredientsResult.list,
    ingredientsDetected,
    ingredientsStatus: ingredientsResult.status || (ingredientsDetected ? 'detected' : 'ingredients_not_detected'),
    warnings: aux.warnings,
    claims: aux.claims,
    usage: aux.usage,
    nutrition: aux.nutrition,
    allergens: aux.allergens,
    rawText: rawText, // preserved for review & user audit
    extractionMetadata: {
      source: 'ocr',
      ocrConfidence,
      psm,
      extractionConfidenceScore: confidenceScore,
      productNameDetected: Boolean(productName),
      brandDetected: Boolean(brand),
      categoryDetected: category !== 'unknown',
      ingredientsDetected,
      ingredientsCount: ingredientsResult.list.length,
      ingredientsFoundHeader: ingredientsResult.foundHeader,
      ingredientsStatus: ingredientsResult.status || (ingredientsDetected ? 'detected' : 'ingredients_not_detected'),
      ingredientsRejectedCount: ingredientsResult.rejectedCount || 0,
      isComplete: ingredientsResult.isComplete,
      lowConfidence: lowOcrConfidence || confidenceScore < 60 || !ingredientsDetected,
      uncertainties
    }
  };
}

/**
 * mergeExtractions
 * Combines extraction results from up to 4 images of the same product
 * (e.g., front label for product/brand + back label for ingredients).
 * Carefully deduplicates ingredients and preserves the highest-confidence entries.
 */
function mergeExtractions(extractions = []) {
  const valid = (Array.isArray(extractions) ? extractions : []).filter(Boolean);
  if (valid.length === 0) return extractProductAndIngredients('');
  if (valid.length === 1) return valid[0];

  // 1. Product identity: score candidates across all images (order-independent)
  let bestName = null;
  let bestNameScore = -1;
  let bestBrand = null;
  let bestBrandScore = -1;
  let bestCategory = 'unknown';

  for (const ext of valid) {
    const p = ext.product || {};
    if (p.name) {
      const s = scoreIdentityCandidate(p.name, ext, false);
      if (s > bestNameScore) {
        bestNameScore = s;
        bestName = p.name;
      }
    }
    if (p.brand) {
      const s = scoreIdentityCandidate(p.brand, ext, true);
      if (s > bestBrandScore) {
        bestBrandScore = s;
        bestBrand = p.brand;
      }
    }
    if (bestCategory === 'unknown' && p.category && p.category !== 'unknown') {
      bestCategory = p.category;
    }
  }

  // 2. Deduplicate ingredients carefully (normalizing brackets/spacing for comparison only)
  const normKey = (str) => (str || '')
    .toLowerCase()
    .replace(/[\[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const mergedIngredients = [];
  const seenMap = new Map(); // normKey -> index in mergedIngredients

  for (const ext of valid) {
    const list = Array.isArray(ext.ingredients) ? ext.ingredients : [];
    for (const ing of list) {
      if (!ing || !ing.name) continue;
      const key = normKey(ing.name);
      if (!key) continue;

      if (!seenMap.has(key)) {
        seenMap.set(key, mergedIngredients.length);
        mergedIngredients.push({
          ...ing,
          position: mergedIngredients.length + 1
        });
      } else {
        // Keep the higher-confidence or verified entry if duplicate appears across images
        const existingIdx = seenMap.get(key);
        const existing = mergedIngredients[existingIdx];
        const newScore = ing.extractionConfidence || 0;
        const oldScore = existing.extractionConfidence || 0;
        if ((ing.status === 'verified' && existing.status !== 'verified') || newScore > oldScore) {
          mergedIngredients[existingIdx] = {
            ...ing,
            position: existing.position
          };
        }
      }
    }
  }

  // 3. Merge auxiliary arrays & rawText
  const dedupeStrings = (arrays) => Array.from(new Set(
    arrays.flat().filter(x => typeof x === 'string' && x.trim().length > 0).map(x => x.trim())
  ));

  const warnings = dedupeStrings(valid.map(e => e.warnings || []));
  const claims = dedupeStrings(valid.map(e => e.claims || []));
  const usage = dedupeStrings(valid.map(e => e.usage || []));
  const allergens = dedupeStrings(valid.map(e => e.allergens || []));

  const nutritionMap = new Map();
  for (const ext of valid) {
    for (const n of (ext.nutrition || [])) {
      if (n && n.name && !nutritionMap.has(n.name.toLowerCase())) {
        nutritionMap.set(n.name.toLowerCase(), n);
      }
    }
  }
  const nutrition = Array.from(nutritionMap.values());

  const rawText = valid
    .map((e, i) => (e.rawText ? `--- Photo ${i + 1} ---\n${e.rawText}` : ''))
    .filter(Boolean)
    .join('\n\n');

  const ocrScores = valid
    .map(e => e.extractionMetadata?.ocrConfidence)
    .filter(s => typeof s === 'number');
  const avgOcrConfidence = ocrScores.length > 0
    ? Math.round(ocrScores.reduce((a, b) => a + b, 0) / ocrScores.length)
    : 75;

  const confScores = valid
    .map(e => e.extractionMetadata?.extractionConfidenceScore)
    .filter(s => typeof s === 'number');
  const maxExtConf = confScores.length > 0 ? Math.max(...confScores) : 75;

  const ingredientsDetected = mergedIngredients.length > 0;
  const rejectedCount = valid.reduce((sum, e) => sum + (e.extractionMetadata?.ingredientsRejectedCount || 0), 0);

  return {
    product: {
      name: bestName,
      brand: bestBrand,
      category: bestCategory
    },
    ingredients: mergedIngredients,
    ingredientsDetected,
    ingredientsStatus: ingredientsDetected ? 'detected' : 'ingredients_not_detected',
    warnings,
    claims,
    usage,
    nutrition,
    allergens,
    rawText,
    extractionMetadata: {
      source: 'ocr_multi',
      imagesProcessed: valid.length,
      ocrConfidence: avgOcrConfidence,
      extractionConfidenceScore: ingredientsDetected ? maxExtConf : Math.min(maxExtConf, 30),
      productNameDetected: Boolean(bestName),
      brandDetected: Boolean(bestBrand),
      categoryDetected: bestCategory !== 'unknown',
      ingredientsDetected,
      ingredientsCount: mergedIngredients.length,
      ingredientsFoundHeader: valid.some(e => e.extractionMetadata?.ingredientsFoundHeader),
      ingredientsStatus: ingredientsDetected ? 'detected' : 'ingredients_not_detected',
      ingredientsRejectedCount: rejectedCount,
      isComplete: valid.some(e => e.extractionMetadata?.isComplete),
      lowConfidence: !ingredientsDetected || avgOcrConfidence < 55,
      uncertainties: ingredientsDetected
        ? []
        : ['No ingredient list was detected across the uploaded photos.']
    }
  };
}

module.exports = {
  extractProductAndIngredients,
  mergeExtractions,
  detectCategory,
  extractBrandAndName,
  parseIngredients,
  parseAuxiliaryFields,
  cleanIngredientString,
  splitIngredientsHonoringParentheses,
  validateIngredient,
  classifyIngredientStatus,
  isolateIngredientSection
};
