const mongoose = require('mongoose');
require('dotenv').config();
const connectDB = require('../config/db');
const { isDbConnected } = require('../config/db');
const KnowledgeSource = require('../models/KnowledgeSource');
const embeddingService = require('../services/rag/embeddingService');
const vectorStoreService = require('../services/rag/vectorStoreService');
const { SEED_KNOWLEDGE_SOURCES: BASE_SOURCES } = require('./seedDatabase');
const crypto = require('crypto');

// Additional curated regulatory knowledge sources to enrich RAG coverage
const EXTRA_KNOWLEDGE_SOURCES = [
  {
    source_id: 'KS-WHO-PARABENS-2021',
    authority_level: 'WHO',
    title: 'WHO Chemical Safety Monograph on Parabens in Consumer Products',
    section: 'Section 2: Endocrine Activity & Sensitization',
    publication_year: 2021,
    url: 'https://www.who.int/publications/monographs/parabens-safety.pdf',
    content_chunks: [
      {
        chunk_id: 'chunk_who_parabens_001',
        text: 'Methylparaben is widely utilized as an antifungal preservative. High-concentration exposures have raised concerns regarding endocrine activity, and individuals with compromised skin barriers are advised caution.',
        ingredient_keyword: 'parabens',
        domain: 'Skincare / Preservatives'
      }
    ]
  },
  {
    source_id: 'KS-FDA-HYALURONIC-2022',
    authority_level: 'FDA',
    title: 'US FDA Cosmetic Ingredient Review: Hyaluronic Acid and Derivatives',
    section: 'Section 3: Humectant Safety in Dermal Formulations',
    publication_year: 2022,
    url: 'https://www.fda.gov/cosmetics/cosmetic-ingredients/hyaluronic-acid',
    content_chunks: [
      {
        chunk_id: 'chunk_fda_ha_001',
        text: 'Sodium hyaluronate and hyaluronic acid are safe cosmetic humectants that bind water up to 1000 times their molecular weight, providing stratum corneum hydration without significant irritation.',
        ingredient_keyword: 'sodium hyaluronate',
        domain: 'Skincare / Humectants'
      }
    ]
  },
  {
    source_id: 'KS-PUBMED-CENTELLA-2022',
    authority_level: 'PubMed',
    title: 'NCBI PubMed Systematic Review: Pharmacological Properties of Centella Asiatica',
    section: 'Dermatological Pharmacology',
    publication_year: 2022,
    url: 'https://pubmed.ncbi.nlm.nih.gov/34215689/',
    content_chunks: [
      {
        chunk_id: 'chunk_pubmed_centella_001',
        text: 'Centella asiatica extract contains active triterpenoids (asiaticoside, madecassic acid) documented to stimulate collagen synthesis, reduce epidermal erythema, and accelerate skin barrier repair.',
        ingredient_keyword: 'centella asiatica',
        domain: 'Skincare / Botanicals'
      }
    ]
  },
  {
    source_id: 'KS-WHO-SUGARS-2020',
    authority_level: 'WHO',
    title: 'WHO Guideline: Sugars Intake for Adults and Children',
    section: 'Dietary Recommendations',
    publication_year: 2020,
    url: 'https://www.who.int/publications/i/item/9789241549028',
    content_chunks: [
      {
        chunk_id: 'chunk_who_sugars_001',
        text: 'WHO strongly recommends reducing free sugars intake (including sugar, sucrose, and invert sugar syrup) to less than 10% of total daily energy intake to minimize cardiovascular and dental risk.',
        ingredient_keyword: 'sugar',
        domain: 'Food / Nutrition'
      }
    ]
  },
  {
    source_id: 'KS-FSSAI-PALMOIL-2021',
    authority_level: 'FSSAI',
    title: 'FSSAI Standards for Edible Fats and Oils',
    section: 'Section 2.2: Palm Oil and Saturated Fatty Acids',
    publication_year: 2021,
    url: 'https://www.fssai.gov.in/standards/edible_fats_2021.pdf',
    content_chunks: [
      {
        chunk_id: 'chunk_fssai_palm_001',
        text: 'Palm oil is a permitted edible vegetable fat under FSSAI regulations. Due to high palmitic saturated fatty acid content (approx 44%), nutritional declarations must clearly state saturated and trans fat content.',
        ingredient_keyword: 'palm oil',
        domain: 'Food / Fats'
      }
    ]
  }
];

const ALL_SEED_SOURCES = [...BASE_SOURCES, ...EXTRA_KNOWLEDGE_SOURCES];

async function ingestKnowledgeBase() {
  try {
    console.log('[Ingest] Initializing Vector Store...');
    await vectorStoreService.initialize();

    console.log('[Ingest] Connecting to MongoDB (if available)...');
    await connectDB();

    let sources = [];
    if (isDbConnected()) {
      try {
        sources = await KnowledgeSource.find({}).lean();
        console.log(`[Ingest] Fetched ${sources.length} sources from MongoDB.`);
      } catch (e) {
        console.warn('[Ingest] Could not fetch from MongoDB:', e.message);
      }
    }

    if (!sources || sources.length === 0) {
      console.log(`[Ingest] Using ${ALL_SEED_SOURCES.length} seed knowledge sources.`);
      sources = ALL_SEED_SOURCES;
    }

    console.log(`[Ingest] Beginning embedding generation for ${sources.length} knowledge sources...`);
    let totalChunks = 0;

    for (const source of sources) {
      const sourceId = source.source_id || (source._id ? source._id.toString() : 'KS-GEN');
      const authority = source.authority_level || source.authority || 'REGULATORY';
      const title = source.title || 'Regulatory Standard';
      const section = source.section || '';
      const year = source.publication_year || 2022;
      const url = source.url || '';

      console.log(`  -> Processing: ${title} (${authority})`);

      // If document already has content_chunks, use them
      const chunks = (source.content_chunks && source.content_chunks.length > 0)
        ? source.content_chunks.map((c, idx) => ({
            text: c.text,
            chunkId: c.chunk_id || `${sourceId}_chunk_${idx}`,
            keyword: c.ingredient_keyword || null,
            domain: c.domain || 'General'
          }))
        : (source.content ? [{ text: source.content, chunkId: `${sourceId}_chunk_0`, keyword: null, domain: 'General' }] : []);

      for (let idx = 0; idx < chunks.length; idx++) {
        const chunk = chunks[idx];
        const embedding = await embeddingService.generateEmbedding(chunk.text);
        const hash = crypto.createHash('md5').update(`${sourceId}-${chunk.chunkId || idx}`).digest('hex');

        const metadata = {
          sourceId,
          title,
          authority,
          section,
          year,
          url,
          chunkId: chunk.chunkId,
          chunkIndex: idx,
          keyword: chunk.keyword,
          domain: chunk.domain
        };

        await vectorStoreService.addVector(hash, embedding, chunk.text, metadata);
        totalChunks++;
      }
    }

    console.log('[Ingest] Persisting vector store to disk...');
    await vectorStoreService.save();
    console.log(`✅ [Ingest] Successfully ingested ${totalChunks} chunks into vector_store.json!`);

  } catch (error) {
    console.error('Ingestion failed:', error);
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

if (require.main === module) {
  ingestKnowledgeBase().then(() => process.exit(0));
}

module.exports = ingestKnowledgeBase;
