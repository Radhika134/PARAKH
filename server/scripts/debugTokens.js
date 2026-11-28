require('dotenv').config();
const { parseIngredients, isolateIngredientSection } = require('../services/extractionService');

const OCR_BLOCK = `100% SAFE AND DERMATOLOGICALLY TESTED.
DIRECTIONS: Dot the moisturizer on clean face & neck. Massage
gently in an upward motion until completely absorbed. Use twice
daity for best results. Follow up with SPF during daytime.

CAUTION: Please read the ingredient label carefully before using it
to check for specific allergy concerns. Always patch test before
using. Avoid contact with eyes.

INGREDIENTS: Aqua, Caprylic/Capric Triglyceride, Glycerin,
Glyceryl Stearate (and) PEG-100 Stearate, Cetyl Alcohol, Cetearyl
Otivate land] Sorbitan Olivate, Cyclopentasiloxane, Cyclopenta-
siloxane [and) Dimethicone Crosspolymer, Sodium Polyacrylate
land] Dicaprylyl Carbonate land] Potyglyceryt-3 Caprate,
Dimethicane, C14-22 Alcohols land) C12-20 Alkyl Glucoside,
Xylitylglucoside [and] Anhydroxylitol [and] Xylitol, Stearic Acid, Olea
Europaea [Olivel Fruit Oil, Simmondsia Chinensis LJojobal Seed Oil,
Laminaria Digitata Extract [and] Hydrogenated Lecithin (and)
Cetyl-PG Hydroxyethyl Palmitamide (and) Ceramide 1, 2,3.4,6l| [and]
Cholesterol [and] 1,2-hexanediol, Sedium Hyaluronate, Glycerin
[and] Agua [and] Vaccinium Angustifalium [Blueberry] Fruit Extract,
Aqua [and] Oryze Sativa [Rice] Extract [and] Saccharomyces ferment
Lysate filtrate {and) Citric acid [and] Sodium Benzoate [and]
Potassium sorbate, Polyglutamic Acid, Lactobacillus [and]
Maltodextrin, Tocopheryl Acetate, Xanthan Gum, Disodium EDTA,
Sodium Hydroxide, BHT, Phenoxyethanol [and] Ethylhexylglycerin.
FOR EXTERNAL USE ONLY. STORE IN A COOL & DRY PLACE`;

const sec = isolateIngredientSection(OCR_BLOCK);
console.log('--- ISOLATED BLOCK START ---');
console.log(JSON.stringify(sec.block.slice(0, 100)));
console.log('foundHeader:', sec.foundHeader);

const res = parseIngredients(OCR_BLOCK, 87);
console.log('Result status:', res.status);
console.log('Detected count:', res.list.length);
console.log('Rejected count:', res.rejectedCount);
console.log('\n--- Detected Ingredients ---');
res.list.forEach((ing, i) => {
  console.log(`${i + 1}. [${ing.status}] ${ing.name}`);
});

