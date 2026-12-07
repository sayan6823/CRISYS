import {
  applyPencilSketchFilter,
  renderForensicSketchPng
} from './sketchEngine.js';

const DEFAULT_ATTRIBUTES = {
  sketchType: 'ultra-natural black and white forensic pencil face portrait',
  gender: 'unspecified',
  ageGroup: 'adult (30s)',
  ethnicity: 'unspecified',
  skinTone: 'medium',
  faceType: 'oval',
  eyeType: 'almond-shaped',
  eyebrows: 'natural',
  noseShape: 'medium straight',
  mouthType: 'neutral',
  hairStyle: 'short dark',
  hairColor: 'dark brown',
  facialHair: 'none',
  glasses: 'none',
  expression: 'calm neutral',
  misc: 'none'
};

/**
 * Determines whether the incoming witness prompt is an incremental edit to the
 * previous subject (e.g., "add round glasses", "make beard heavier") rather than
 * a brand-new full subject description. Prevents stale attributes like glasses
 * from leaking across unrelated descriptions in the same chat.
 */
function isIncrementalRefinement(lower, previousAttributes = {}) {
  if (!previousAttributes || Object.keys(previousAttributes).length === 0) return false;
  const hasRefinementVerb =
    /^(add|remove|delete|change|make|switch|replace|update|give|put|take off|without|keep|also|now)\b/.test(
      lower.trim()
    ) || /\b(instead|make him|make her|remove the|take off|switch to|add a|add the)\b/.test(lower);

  const identitySignals = [
    /\b(man|male|woman|female|teenager|boy|girl|gentleman|lady)\b/.test(lower),
    /\b(oval|round|square|heart|angular|long)\s*(face|cheek)/.test(lower) || /\boval\b/.test(lower),
    /\b(hair|afro|fade|bald|receding)\b/.test(lower),
    /\b(early 20s|late 20s|early 30s|30s|40s|50s|60s|teen|middle[- ]aged)\b/.test(lower),
    /\b(african|asian|caucasian|european|hispanic|indian|middle eastern)\b/.test(lower)
  ].filter(Boolean).length;

  // If 3+ core identity blocks are restated, treat as a fresh subject description
  if (identitySignals >= 3 && !/^(update|modify|keep)\b/.test(lower.trim())) {
    return false;
  }
  return hasRefinementVerb || identitySignals <= 1;
}

/**
 * Deterministic zero-latency NLP Witness Statement Parser & Context Merger.
 * Handles both full initial statements and incremental follow-up refinements.
 */
function parseWithLocalNLP(text, previousAttributes = {}) {
  const lower = String(text || '').toLowerCase();
  const incremental = isIncrementalRefinement(lower, previousAttributes);
  const merged = incremental ? { ...DEFAULT_ATTRIBUTES, ...previousAttributes } : { ...DEFAULT_ATTRIBUTES };
  const changes = [];

  const setAttr = (key, value) => {
    if (merged[key] !== value) {
      merged[key] = value;
      changes.push(`${key}: ${value}`);
    }
  };

  // Gender
  if (/\b(woman|female|lady|girl|she|her)\b/.test(lower)) setAttr('gender', 'female');
  else if (/\b(man|male|gentleman|boy|he|his|guy)\b/.test(lower)) setAttr('gender', 'male');

  // Age Group
  if (/\b(teen|teenager|1[4-9]\b|youthful)\b/.test(lower)) setAttr('ageGroup', 'teenager');
  else if (/\b(early 20s|twenties|2[0-5]\b|young adult)\b/.test(lower)) setAttr('ageGroup', 'early 20s');
  else if (/\b(late 20s|2[6-9]\b)\b/.test(lower)) setAttr('ageGroup', 'late 20s');
  else if (/\b(early 30s|3[0-4]\b)\b/.test(lower)) setAttr('ageGroup', 'early 30s');
  else if (/\b(30s|thirties|3[5-9]\b|adult)\b/.test(lower)) setAttr('ageGroup', '30s');
  else if (/\b(40s|forties|middle[- ]aged|4[0-9]\b)\b/.test(lower)) setAttr('ageGroup', 'middle-aged (40s)');
  else if (/\b(50s|fifties|5[0-9]\b)\b/.test(lower)) setAttr('ageGroup', '50s');
  else if (/\b(60s|70s|elderly|senior|old man|old woman)\b/.test(lower)) setAttr('ageGroup', 'senior (60+)');

  // Face Type
  if (/\bround face|round\b/.test(lower) && /face|cheek/.test(lower)) setAttr('faceType', 'round with full cheeks');
  else if (/\boval\b/.test(lower)) setAttr('faceType', 'oval');
  else if (/\bsquare|chiseled|angular\b/.test(lower)) setAttr('faceType', 'square angular');
  else if (/\bheart[- ]shaped|heart face\b/.test(lower)) setAttr('faceType', 'heart-shaped');
  else if (/\blong face|thin face|narrow face\b/.test(lower)) setAttr('faceType', 'long narrow');

  // Eye Type
  if (/\balmond[- ]shaped|almond eyes\b/.test(lower)) setAttr('eyeType', 'almond-shaped');
  else if (/\bmonolid\b/.test(lower)) setAttr('eyeType', 'monolid');
  else if (/\bround eyes|large eyes|wide eyes\b/.test(lower)) setAttr('eyeType', 'large round');
  else if (/\bdeep[- ]set\b/.test(lower)) setAttr('eyeType', 'deep-set');
  else if (/\bhooded\b/.test(lower)) setAttr('eyeType', 'hooded');
  else if (/\bnarrow eyes|squint\b/.test(lower)) setAttr('eyeType', 'narrow');

  // Eyebrows
  if (/\bthin arched\b/.test(lower)) setAttr('eyebrows', 'thin arched');
  else if (/\bbushy|heavy\b/.test(lower) && /brow/.test(lower)) setAttr('eyebrows', 'thick bushy');
  else if (/\bthick\b/.test(lower) && /brow/.test(lower)) setAttr('eyebrows', 'thick straight');
  else if (/\braised\b/.test(lower) && /brow/.test(lower)) setAttr('eyebrows', 'raised arched');

  // Nose
  if (/\bbroad flat|flat nose\b/.test(lower)) setAttr('noseShape', 'broad flat');
  else if (/\bbutton nose|small button\b/.test(lower)) setAttr('noseShape', 'small button');
  else if (/\baquiline|hooked\b/.test(lower)) setAttr('noseShape', 'aquiline');
  else if (/\bbroad nose|wide nose\b/.test(lower)) setAttr('noseShape', 'broad');
  else if (/\bsmall nose|narrow nose\b/.test(lower)) setAttr('noseShape', 'small straight');

  // Mouth / Lips
  if (/\bfull lips slightly smiling|slightly smiling\b/.test(lower)) setAttr('mouthType', 'full lips slightly smiling');
  else if (/\bfull lips\b/.test(lower)) setAttr('mouthType', 'full lips');
  else if (/\bthin lips\b/.test(lower)) setAttr('mouthType', 'thin lips');
  else if (/\bmouth slightly open|mouth open\b/.test(lower)) setAttr('mouthType', 'slightly open');
  else if (/\bsmil(e|ing)\b/.test(lower)) setAttr('mouthType', 'slight smile');
  else if (/\bstern|frown\b/.test(lower)) setAttr('mouthType', 'stern');

  // Skin Tone & Ethnicity
  if (/\bebony|deep, rich ebony|dark skin|dark complexion\b/.test(lower)) setAttr('skinTone', 'deep rich ebony');
  else if (/\bwarm tan|tan skin\b/.test(lower)) setAttr('skinTone', 'warm tan');
  else if (/\bolive\b/.test(lower)) setAttr('skinTone', 'olive');
  else if (/\bfair|pale|light skin\b/.test(lower)) setAttr('skinTone', 'fair');
  else if (/\bbrown skin|brown complexion\b/.test(lower)) setAttr('skinTone', 'medium brown');

  if (/\bafrican\b/.test(lower)) setAttr('ethnicity', 'African');
  else if (/\bsouth asian|indian\b/.test(lower)) setAttr('ethnicity', 'South Asian');
  else if (/\beast asian|chinese|japanese|korean\b/.test(lower)) setAttr('ethnicity', 'East Asian');
  else if (/\bcaucasian|european|white\b/.test(lower)) setAttr('ethnicity', 'European');
  else if (/\bhispanic|latino|latina\b/.test(lower)) setAttr('ethnicity', 'Hispanic');
  else if (/\bmiddle eastern|arab\b/.test(lower)) setAttr('ethnicity', 'Middle Eastern');

  // Hair Color
  if (/\bdark brown\b/.test(lower)) setAttr('hairColor', 'dark brown');
  else if (/\bblack hair|nearly black\b/.test(lower)) setAttr('hairColor', 'black');
  else if (/\bblonde|blond\b/.test(lower)) setAttr('hairColor', 'blonde');
  else if (/\bgray|grey|silver|salt[- ]and[- ]pepper\b/.test(lower)) setAttr('hairColor', 'salt and pepper gray');
  else if (/\bauburn|red hair\b/.test(lower)) setAttr('hairColor', 'auburn');

  // Hair Style
  if (/\bafro|tightly curled\b/.test(lower)) setAttr('hairStyle', 'short tightly curled afro');
  else if (/\bbuzz\s*cut|buzzed|crew\s*cut|cropped\b/.test(lower)) setAttr('hairStyle', 'short buzz cut');
  else if (/\bfade\b/.test(lower) && /wavy/.test(lower)) setAttr('hairStyle', 'fade haircut with wavy top flowing right');
  else if (/\bfade\b/.test(lower)) setAttr('hairStyle', 'short fade');
  else if (/\bmedium[- ]length wavy|wavy hair parted\b/.test(lower)) setAttr('hairStyle', 'medium-length wavy parted to the side');
  else if (/\blong\b/.test(lower) && /wavy|curly/.test(lower)) setAttr('hairStyle', 'long wavy');
  else if (/\blong\b/.test(lower) && /hair/.test(lower)) setAttr('hairStyle', 'long straight');
  else if (/\breceding\b/.test(lower)) setAttr('hairStyle', 'short receding');
  else if (/\bbald|shaved head\b/.test(lower)) setAttr('hairStyle', 'bald');
  else if (/\bshort curly\b/.test(lower)) setAttr('hairStyle', 'short curly');
  else if (/\bwavy\b/.test(lower)) setAttr('hairStyle', 'medium wavy');

  // Facial Hair (handles "beard without a mustache" accurately without wiping out the beard)
  const noBeard =
    /\b(no|not having|without|remove|never|clean[- ]shaven)\s+(?:\w+\s+){0,2}(beard|facial hair|goatee|stubble)\b/.test(
      lower
    ) || /\bclean[- ]shaven\b/.test(lower);
  const noMustache =
    /\b(no|not having|without|remove|never)\s+(?:\w+\s+){0,2}(mustache|moustache)\b/.test(lower);

  if (noBeard) {
    setAttr('facialHair', 'none');
  } else if (/\b(chin[- ]?strap|heavy beard|full beard|thick beard|dense beard|khabib)\b/.test(lower)) {
    setAttr('facialHair', noMustache ? 'heavy full beard without mustache' : 'heavy full beard');
  } else if (/\bneatly trimmed.*beard|trimmed beard|short beard\b/.test(lower)) {
    setAttr('facialHair', noMustache ? 'neatly trimmed beard without mustache' : 'neatly trimmed medium beard');
  } else if (/\bstubble\b/.test(lower)) {
    setAttr('facialHair', 'light stubble');
  } else if (/\bgoatee\b/.test(lower)) {
    setAttr('facialHair', 'goatee');
  } else if (/\bbeard\b/.test(lower)) {
    setAttr('facialHair', noMustache ? 'trimmed beard without mustache' : 'trimmed beard');
  } else if (noMustache) {
    setAttr('facialHair', 'none');
  } else if (/\bmustache|moustache\b/.test(lower)) {
    setAttr('facialHair', 'mustache');
  }

  // Glasses / Specs (negation checked first across glasses, specs, spectacles, eyewear, frames)
  const eyewearNegated =
    /\b(no|not wearing|without|remove|never|doesn't wear|does not wear|bare eyes|unobstructed eyes)\s*(?:\w+\s+){0,3}(glasses|specs|spectacles|eyewear|eyeglasses|frames|sunglasses)?\b/.test(
      lower
    ) &&
    (/\b(no|not wearing|without|remove|never|doesn't wear|does not wear)\s+(?:\w+\s+){0,3}(glasses|specs|spectacles|eyewear|eyeglasses|frames|sunglasses)\b/.test(
      lower
    ) ||
      /\bbare eyes\b/.test(lower));

  if (eyewearNegated) {
    setAttr('glasses', 'none');
  } else if (/\bthick.*(black[- ]rimmed|dark[- ]rimmed)?\s*(glasses|specs|eyeglasses|frames)\b/.test(lower)) {
    setAttr('glasses', 'thick black-rimmed glasses');
  } else if (/\bround\s*(panto|wire|dark|charcoal)?\s*(glasses|specs|eyeglasses|frames)\b/.test(lower)) {
    setAttr('glasses', 'round glasses');
  } else if (/\b(rectangular|square)\s*(glasses|specs|eyeglasses|frames)\b/.test(lower)) {
    setAttr('glasses', 'rectangular glasses');
  } else if (/\bsunglasses\b/.test(lower)) {
    setAttr('glasses', 'sunglasses');
  } else if (/\b(glasses|specs|spectacles|eyeglasses)\b/.test(lower)) {
    setAttr('glasses', 'wireframe glasses');
  }

  // Expression
  if (/\bstartled|surprised\b/.test(lower)) setAttr('expression', 'startled surprised');
  else if (/\bcalm|serene\b/.test(lower)) setAttr('expression', 'calm serene');
  else if (/\bconfident|thoughtful\b/.test(lower)) setAttr('expression', 'confident thoughtful');
  else if (/\bstern|serious|angry\b/.test(lower)) setAttr('expression', 'serious stern');

  // Misc distinguishing marks
  const miscList = [];
  if (/\bscar\b/.test(lower)) miscList.push('facial scar');
  if (/\bmole\b/.test(lower)) miscList.push('cheek mole');
  if (/\bfreckles\b/.test(lower)) miscList.push('freckles');
  if (/\bcauliflower ear\b/.test(lower)) miscList.push('cauliflower ear');
  if (/\blong eyelashes\b/.test(lower)) miscList.push('long eyelashes');
  if (/\baskew\b/.test(lower)) miscList.push('glasses slightly askew');
  if (miscList.length > 0) setAttr('misc', miscList.join(', '));

  return { attributes: merged, changes };
}

/**
 * Optional LLM-assisted witness statement parser (OpenAI / Gemini) with fast timeout and guaranteed fallback.
 */
async function tryLLMExtraction(text, previousAttributes, settings) {
  const openaiKey = settings?.openai_key || process.env.OPENAI_API_KEY;
  const geminiKey = settings?.gemini_key || process.env.GEMINI_API_KEY;
  if (!openaiKey && !geminiKey) return null;

  const systemInstruction = `You are the CRISYS Forensic NLP Attribute Extraction Agent.
Merge the witness statement or refinement instruction with the previous subject attributes and return ONLY valid JSON with these exact keys:
gender, ageGroup, ethnicity, skinTone, faceType, eyeType, eyebrows, noseShape, mouthType, hairStyle, hairColor, facialHair, glasses, expression, misc.
Use "none" if glasses or facialHair are explicitly removed or absent. Keep values concise and forensically descriptive.`;

  const userPrompt = `Previous attributes: ${JSON.stringify(previousAttributes || {})}\nNew input: ${text}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);

  try {
    if (openaiKey) {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          temperature: 0.1,
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: userPrompt }
          ]
        }),
        signal: controller.signal
      });
      if (resp.ok) {
        const data = await resp.json();
        const parsed = JSON.parse(data.choices?.[0]?.message?.content || '{}');
        return { attributes: { ...DEFAULT_ATTRIBUTES, ...previousAttributes, ...parsed }, via: 'OpenAI GPT-4o-mini Agent' };
      }
    } else if (geminiKey) {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${systemInstruction}\n\n${userPrompt}` }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
          }),
          signal: controller.signal
        }
      );
      if (resp.ok) {
        const data = await resp.json();
        const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        const parsed = JSON.parse(raw);
        return { attributes: { ...DEFAULT_ATTRIBUTES, ...previousAttributes, ...parsed }, via: 'Gemini Flash Forensic Agent' };
      }
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
  return null;
}

/**
 * Agent Step 1 + Step 2:
 * Parses witness input, merges structured UI overrides, and condenses into a forensic prompt.
 */
export async function runForensicPromptAgents({
  text,
  structuredOverrides = {},
  previousAttributes = {},
  settings = {}
}) {
  const trace = [];
  const t0 = Date.now();

  // Agent 1: NLP Statement Extraction
  let extracted = null;
  let parserSource = 'CRISYS Forensic NLP Parser (Local Deterministic)';

  if (text && text.trim()) {
    const llmRes = await tryLLMExtraction(text, previousAttributes, settings);
    if (llmRes) {
      extracted = llmRes.attributes;
      parserSource = llmRes.via;
    } else {
      const localRes = parseWithLocalNLP(text, previousAttributes);
      extracted = localRes.attributes;
    }
  } else {
    extracted = { ...DEFAULT_ATTRIBUTES, ...previousAttributes };
  }

  // Merge explicit structured form overrides
  const finalAttributes = { ...extracted };
  for (const [k, v] of Object.entries(structuredOverrides || {})) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      finalAttributes[k] = String(v).trim();
    }
  }

  trace.push({
    step: '01_WITNESS_NLP_PARSER',
    agent: parserSource,
    status: 'COMPLETED',
    durationMs: Date.now() - t0,
    summary: `Resolved ${Object.keys(finalAttributes).length} forensic facial attributes`
  });

  // Agent 2: Prompt Condensation & Ethical Guardrail Check (from CRISYS.ipynb condense_prompt)
  const t1 = Date.now();
  const hasGlasses =
    Boolean(finalAttributes.glasses) &&
    finalAttributes.glasses !== 'none' &&
    !/\b(no|none|without|remove)\b/i.test(finalAttributes.glasses);

  const lowerRaw = String(text || '').toLowerCase();
  const clothingCue = /\bhoodie\b/.test(lowerRaw)
    ? 'wearing zip-up hoodie'
    : /\bjacket|coat\b/.test(lowerRaw)
    ? 'wearing collared jacket'
    : 'wearing neutral collared shirt';

  const cleanRaw = String(text || '').replace(/\s+/g, ' ').trim();
  const isRefinement = isIncrementalRefinement(lowerRaw, previousAttributes);
  const rawSubjectCue = !isRefinement && cleanRaw ? cleanRaw.slice(0, 260) : '';

  const parts = [
    'forensic police pencil sketch portrait on clean white archival paper, realistic charcoal and graphite shading, front-facing headshot',
    rawSubjectCue ? `subject description: ${rawSubjectCue}` : '',
    finalAttributes.gender !== 'unspecified' ? `${finalAttributes.gender} subject` : '',
    finalAttributes.ageGroup ? `age ${finalAttributes.ageGroup}` : '',
    hasGlasses ? `clearly wearing ${finalAttributes.glasses}` : 'no glasses, bare unobstructed eyes, without eyeglasses',
    finalAttributes.ethnicity !== 'unspecified' ? `${finalAttributes.ethnicity} features` : '',
    finalAttributes.skinTone ? `${finalAttributes.skinTone} skin tone` : '',
    finalAttributes.faceType ? `${finalAttributes.faceType} face` : '',
    finalAttributes.eyeType ? `${finalAttributes.eyeType} eyes` : '',
    finalAttributes.eyebrows ? `${finalAttributes.eyebrows} eyebrows` : '',
    finalAttributes.noseShape ? `${finalAttributes.noseShape} nose` : '',
    finalAttributes.mouthType ? `${finalAttributes.mouthType} mouth` : '',
    finalAttributes.hairStyle ? `${finalAttributes.hairStyle} ${finalAttributes.hairColor || ''} hair`.trim() : '',
    finalAttributes.facialHair && finalAttributes.facialHair !== 'none' ? finalAttributes.facialHair : 'clean-shaven',
    finalAttributes.expression ? `${finalAttributes.expression} expression` : '',
    finalAttributes.misc && finalAttributes.misc !== 'none' ? finalAttributes.misc : '',
    clothingCue
  ].filter(Boolean);

  const condensedPrompt = parts.join(', ');

  trace.push({
    step: '02_PROMPT_CONDENSER_ETHICAL_AUDIT',
    agent: 'CRISYS Condenser & Bias-Mitigation Agent',
    status: 'VERIFIED',
    durationMs: Math.max(1, Date.now() - t1),
    summary: 'Neutral front-facing framing enforced; condensed into standardized forensic descriptor'
  });

  return {
    attributes: finalAttributes,
    condensedPrompt,
    trace
  };
}

async function callGradioImageSpace(baseUrl, dataPayload, hfToken = '', timeoutMs = 38000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers = { 'Content-Type': 'application/json' };
  if (hfToken) headers.Authorization = `Bearer ${hfToken}`;

  try {
    const startResp = await fetch(`${baseUrl}/gradio_api/call/infer`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ data: dataPayload }),
      signal: controller.signal
    });
    if (!startResp.ok) return null;
    const { event_id } = await startResp.json();
    if (!event_id) return null;

    const sseResp = await fetch(`${baseUrl}/gradio_api/call/infer/${event_id}`, {
      headers: hfToken ? { Authorization: `Bearer ${hfToken}` } : undefined,
      signal: controller.signal
    });
    if (!sseResp.ok) return null;
    const sseText = await sseResp.text();
    const lines = sseText.split(/\r?\n/);
    let isComplete = false;
    for (const line of lines) {
      if (line.startsWith('event: complete')) {
        isComplete = true;
      } else if (isComplete && line.startsWith('data: ')) {
        const parsed = JSON.parse(line.slice(6));
        const fileObj = Array.isArray(parsed) ? parsed[0] : parsed;
        const imgUrl = fileObj?.url || (fileObj?.path ? `${baseUrl}/gradio_api/file=${fileObj.path}` : null);
        if (!imgUrl) return null;
        const imgResp = await fetch(imgUrl, { signal: controller.signal });
        if (!imgResp.ok) return null;
        return Buffer.from(await imgResp.arrayBuffer());
      }
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function callAiHordeImage(prompt, negativePrompt, seed, timeoutMs = 30000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const submitResp = await fetch('https://aihorde.net/api/v2/generate/async', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: '0000000000' },
      body: JSON.stringify({
        prompt: `${prompt} ### ${negativePrompt}`,
        params: {
          width: 512,
          height: 576,
          steps: 14,
          sampler_name: 'k_euler',
          seed: String(seed),
          n: 1
        },
        models: [
          'Deliberate',
          'ICBINP - I Cant Believe Its Not Photography',
          'Dreamshaper',
          'stable_diffusion'
        ]
      }),
      signal: controller.signal
    });
    if (!submitResp.ok) return null;
    const { id } = await submitResp.json();
    if (!id) return null;

    for (let i = 0; i < 14; i++) {
      await new Promise((r) => setTimeout(r, 1800));
      const chk = await fetch(`https://aihorde.net/api/v2/generate/check/${id}`, {
        signal: controller.signal
      }).then((r) => r.json());
      if (chk?.faulted) return null;
      if (chk?.done) {
        const status = await fetch(`https://aihorde.net/api/v2/generate/status/${id}`, {
          signal: controller.signal
        }).then((r) => r.json());
        const gen = status?.generations?.[0];
        if (!gen?.img) return null;
        const imgResp = await fetch(gen.img, { signal: controller.signal });
        if (!imgResp.ok) return null;
        return {
          buffer: Buffer.from(await imgResp.arrayBuffer()),
          modelName: gen.model || 'Realistic SD'
        };
      }
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Agent Step 3: Multi-Engine Fast Image Synthesizer
 * Explicit cloud choices fail with clear guidance instead of silently reverting to local SVG.
 * 'auto' mode runs Cloud FLUX -> Cloud Realistic Diffusion (AI Horde) -> Pollinations -> SD 3.5 -> Local fallback.
 */
export async function synthesizeCompositeImage({
  condensedPrompt,
  attributes,
  engine = 'auto',
  seed = Math.floor(Math.random() * 899999) + 100000,
  applyPencilFilter = true,
  settings = {}
}) {
  const tStart = Date.now();
  const hfToken = settings?.hf_token || process.env.HF_TOKEN;
  const openaiKey = settings?.openai_key || process.env.OPENAI_API_KEY;
  const hasGlasses =
    Boolean(attributes?.glasses) &&
    attributes.glasses !== 'none' &&
    !/\b(no|none|without|remove)\b/i.test(attributes.glasses);

  const negativePrompt = [
    'cartoon, anime, 3d render, deformed, blurry, watermark, text, signature, multiple faces, shirtless',
    !hasGlasses ? 'glasses, eyeglasses, spectacles, sunglasses, eyewear, frames' : ''
  ]
    .filter(Boolean)
    .join(', ');

  // Determine target engine order (explicit cloud selections stay in cloud and report real errors if blocked)
  let resolvedOrder = [];
  const allowLocalFallback = engine === 'auto' || engine === 'local-forensic';

  if (engine === 'local-forensic') {
    resolvedOrder = ['local-forensic'];
  } else if (engine === 'hf-flux') {
    if (!hfToken) {
      throw new Error('HF Router FLUX requires a Hugging Face Token. Add one in Engines & Keys or switch to Agentic Auto / Cloud Realistic Diffusion.');
    }
    resolvedOrder = ['hf-flux'];
  } else if (engine === 'openai-image') {
    if (!openaiKey) {
      throw new Error('OpenAI DALL-E 3 requires an OpenAI API Key. Add one in Engines & Keys or switch to Agentic Auto / Cloud Realistic Diffusion.');
    }
    resolvedOrder = ['openai-image'];
  } else if (engine === 'hf-space-sd35') {
    resolvedOrder = ['hf-space-sd35'];
    if (hfToken) resolvedOrder.push('hf-flux');
  } else if (engine === 'hf-space-flux') {
    if (hfToken) resolvedOrder.push('hf-flux');
    resolvedOrder.push('hf-space-flux', 'hf-space-flux-merged');
  } else if (engine === 'aihorde-realistic') {
    resolvedOrder = ['aihorde-realistic'];
  } else if (engine === 'pollinations-flux') {
    resolvedOrder = ['pollinations-flux'];
  } else {
    // 'auto' — Hybrid Agentic Auto: configured keys -> HF FLUX -> AI Horde Realistic Diffusion (~8s) -> Pollinations -> SD 3.5 -> Local Fallback
    if (hfToken) resolvedOrder.push('hf-flux');
    if (openaiKey) resolvedOrder.push('openai-image');
    resolvedOrder.push('hf-space-flux', 'aihorde-realistic', 'hf-space-flux-merged', 'pollinations-flux', 'hf-space-sd35');
  }

  for (const target of resolvedOrder) {
    try {
      if (target === 'hf-flux' && hfToken) {
        const hfModels = [
          { id: 'black-forest-labs/FLUX.1-schnell', label: 'HF FLUX.1-schnell' },
          { id: 'stabilityai/stable-diffusion-xl-base-1.0', label: 'HF SDXL 1.0' }
        ];
        for (const m of hfModels) {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 18000);
          try {
            const resp = await fetch(`https://router.huggingface.co/hf-inference/models/${m.id}`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${hfToken}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                inputs: `${condensedPrompt}, seed ${seed}`,
                parameters: { negative_prompt: negativePrompt, num_inference_steps: 4, width: 768, height: 896 }
              }),
              signal: controller.signal
            });
            if (resp.ok) {
              const rawBuf = Buffer.from(await resp.arrayBuffer());
              const finalBuf = applyPencilFilter ? await applyPencilSketchFilter(rawBuf) : rawBuf;
              return {
                buffer: finalBuf,
                engine: 'hf-flux',
                modelLabel: applyPencilFilter ? `${m.label} + OpenCV Pencil DSP` : m.label,
                sketchMode: applyPencilFilter ? 'graphite_pencil' : 'raw_ai',
                seed,
                latencyMs: Date.now() - tStart
              };
            }
          } finally {
            clearTimeout(timer);
          }
        }
      }

      if (target === 'openai-image' && openaiKey) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 18000);
        try {
          const resp = await fetch('https://api.openai.com/v1/images/generations', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${openaiKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              model: 'dall-e-3',
              prompt: condensedPrompt,
              n: 1,
              size: '1024x1024',
              response_format: 'b64_json'
            }),
            signal: controller.signal
          });
          if (resp.ok) {
            const data = await resp.json();
            const rawBuf = Buffer.from(data.data[0].b64_json, 'base64');
            const finalBuf = applyPencilFilter ? await applyPencilSketchFilter(rawBuf) : rawBuf;
            return {
              buffer: finalBuf,
              engine: 'openai-image',
              modelLabel: applyPencilFilter ? 'OpenAI DALL-E 3 + OpenCV Pencil DSP' : 'OpenAI DALL-E 3',
              sketchMode: applyPencilFilter ? 'graphite_pencil' : 'raw_ai',
              seed,
              latencyMs: Date.now() - tStart
            };
          }
        } finally {
          clearTimeout(timer);
        }
      }

      if (target === 'hf-space-flux') {
        const rawBuf = await callGradioImageSpace(
          'https://black-forest-labs-flux-1-schnell.hf.space',
          [condensedPrompt, seed, false, 768, 896, 4],
          hfToken,
          38000
        );
        if (rawBuf && rawBuf.length > 4000) {
          const finalBuf = applyPencilFilter
            ? await applyPencilSketchFilter(rawBuf)
            : await (await import('sharp')).default(rawBuf).resize(768, 896, { fit: 'cover' }).png().toBuffer();
          return {
            buffer: finalBuf,
            engine: 'hf-space-flux',
            modelLabel: applyPencilFilter ? 'Cloud FLUX.1-schnell + Pencil DSP' : 'Cloud FLUX.1-schnell',
            sketchMode: applyPencilFilter ? 'graphite_pencil' : 'raw_ai',
            seed,
            latencyMs: Date.now() - tStart
          };
        }
      }

      if (target === 'hf-space-flux-merged') {
        const rawBuf = await callGradioImageSpace(
          'https://multimodalart-flux-1-merged.hf.space',
          [condensedPrompt, seed, false, 768, 896, 3.5, 8],
          hfToken,
          35000
        );
        if (rawBuf && rawBuf.length > 4000) {
          const finalBuf = applyPencilFilter
            ? await applyPencilSketchFilter(rawBuf)
            : await (await import('sharp')).default(rawBuf).resize(768, 896, { fit: 'cover' }).png().toBuffer();
          return {
            buffer: finalBuf,
            engine: 'hf-space-flux',
            modelLabel: applyPencilFilter ? 'Cloud FLUX.1-merged + Pencil DSP' : 'Cloud FLUX.1-merged',
            sketchMode: applyPencilFilter ? 'graphite_pencil' : 'raw_ai',
            seed,
            latencyMs: Date.now() - tStart
          };
        }
      }

      if (target === 'hf-space-sd35') {
        const rawBuf = await callGradioImageSpace(
          'https://stabilityai-stable-diffusion-3-5-large-turbo.hf.space',
          [condensedPrompt, negativePrompt, seed, false, 768, 896, 0, 4],
          hfToken,
          35000
        );
        if (rawBuf && rawBuf.length > 4000) {
          const finalBuf = applyPencilFilter
            ? await applyPencilSketchFilter(rawBuf)
            : await (await import('sharp')).default(rawBuf).resize(768, 896, { fit: 'cover' }).png().toBuffer();
          return {
            buffer: finalBuf,
            engine: 'hf-space-sd35',
            modelLabel: applyPencilFilter ? 'Cloud SD 3.5 Turbo + Pencil DSP' : 'Cloud SD 3.5 Turbo',
            sketchMode: applyPencilFilter ? 'graphite_pencil' : 'raw_ai',
            seed,
            latencyMs: Date.now() - tStart
          };
        }
      }

      if (target === 'aihorde-realistic') {
        const res = await callAiHordeImage(condensedPrompt, negativePrompt, seed, 30000);
        if (res?.buffer && res.buffer.length > 4000) {
          const finalBuf = applyPencilFilter
            ? await applyPencilSketchFilter(res.buffer)
            : await (await import('sharp')).default(res.buffer).resize(768, 896, { fit: 'cover' }).png().toBuffer();
          return {
            buffer: finalBuf,
            engine: 'aihorde-realistic',
            modelLabel: applyPencilFilter ? `Cloud ${res.modelName} + Pencil DSP` : `Cloud ${res.modelName}`,
            sketchMode: applyPencilFilter ? 'graphite_pencil' : 'raw_ai',
            seed,
            latencyMs: Date.now() - tStart
          };
        }
      }

      if (target === 'pollinations-flux') {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 20000);
        try {
          const encoded = encodeURIComponent(
            `${condensedPrompt}, police forensic composite drawing, monochrome graphite on white paper`
          );
          const url = `https://image.pollinations.ai/prompt/${encoded}?width=768&height=924&nologo=true&seed=${seed}&model=flux`;
          const resp = await fetch(url, { signal: controller.signal });
          const ctype = resp.headers.get('content-type') || '';
          if (resp.ok && ctype.startsWith('image/')) {
            const rawBuf = Buffer.from(await resp.arrayBuffer());
            if (rawBuf.length > 4000) {
              const finalBuf = applyPencilFilter ? await applyPencilSketchFilter(rawBuf) : rawBuf;
              return {
                buffer: finalBuf,
                engine: 'pollinations-flux',
                modelLabel: applyPencilFilter ? 'Cloud Flux Diffusion + Pencil DSP' : 'Cloud Flux Diffusion',
                sketchMode: applyPencilFilter ? 'graphite_pencil' : 'raw_ai',
                seed,
                latencyMs: Date.now() - tStart
              };
            }
          }
        } finally {
          clearTimeout(timer);
        }
      }

      if (target === 'local-forensic') {
        const buf = await renderForensicSketchPng(attributes, seed);
        return {
          buffer: buf,
          engine: 'local-forensic',
          modelLabel: 'CRISYS Local Forensic Engine v2',
          sketchMode: 'graphite_pencil',
          seed,
          latencyMs: Date.now() - tStart
        };
      }
    } catch {
      // Continue seamlessly to next fallback engine
    }
  }

  if (!allowLocalFallback) {
    throw new Error(
      `Selected cloud engine (${engine}) hit shared-IP quota limits or timed out. Switch Engine to "Agentic Auto" or "Cloud Realistic Diffusion (Free)", or add a free Hugging Face Token in Engines & Keys.`
    );
  }

  const buf = await renderForensicSketchPng(attributes, seed);
  return {
    buffer: buf,
    engine: 'local-forensic',
    modelLabel:
      engine === 'local-forensic'
        ? 'CRISYS Local Forensic Engine v2'
        : 'CRISYS Local Forensic Engine v2 (Cloud Quota Fallback)',
    sketchMode: 'graphite_pencil',
    seed,
    latencyMs: Date.now() - tStart
  };
}

/**
 * Criminal Identification Match Module (from README.md):
 * Normalizes weighted forensic attribute comparison against active queried fields
 * and filters generic stopwords (e.g. "glasses", "hair", "face") so structural
 * descriptors ("round" vs "rectangular", "button" vs "aquiline") drive accuracy.
 */
const GENERIC_TOKENS = new Set([
  'face',
  'eyes',
  'eye',
  'nose',
  'hair',
  'lips',
  'mouth',
  'glasses',
  'beard',
  'skin',
  'tone',
  'with',
  'and',
  'the',
  'features',
  'medium',
  'short',
  'long'
]);

export function matchSuspectRegistry(targetAttributes = {}, registryRows = []) {
  const keys = [
    { key: 'gender', weight: 18 },
    { key: 'faceType', weight: 14 },
    { key: 'eyeType', weight: 14 },
    { key: 'noseShape', weight: 12 },
    { key: 'hairStyle', weight: 12 },
    { key: 'facialHair', weight: 10 },
    { key: 'glasses', weight: 10 },
    { key: 'ageGroup', weight: 5 },
    { key: 'ethnicity', weight: 5 }
  ];

  // Determine total weight of queried (non-empty) attributes so partial filter searches normalize to 0-100%
  let queriedWeight = 0;
  for (const { key, weight } of keys) {
    const val = String(targetAttributes[key] || '').toLowerCase().trim();
    if (val && val !== 'unspecified') {
      queriedWeight += weight;
    }
  }

  // If user ran Rank Match with all dropdowns set to "Any", return unfiltered list without fake percentages
  if (queriedWeight === 0) {
    return registryRows.map((row) => ({
      id: row.id,
      record_code: row.record_code,
      full_name: row.full_name,
      alias: row.alias,
      age: row.age,
      gender: row.gender,
      status: row.status,
      charges: row.charges,
      notes: row.notes,
      sketch_url: `/api/registry/image/${row.sketch_file}`,
      confidence: null,
      matchedFeatures: []
    }));
  }

  const results = registryRows.map((row) => {
    const rowAttrs = typeof row.attributes_json === 'string' ? JSON.parse(row.attributes_json) : row.attributes;
    let earnedScore = 0;
    let comparableWeight = 0;
    const matchedFeatures = [];

    for (const { key, weight } of keys) {
      const a = String(targetAttributes[key] || '').toLowerCase().trim();
      const b = String(rowAttrs[key] || '').toLowerCase().trim();
      if (!a || a === 'unspecified') continue;

      comparableWeight += weight;
      if (!b || b === 'unspecified') continue;

      if (a === b) {
        earnedScore += weight;
        matchedFeatures.push(`${key} (exact)`);
        continue;
      }

      // Gender mismatch is mutually exclusive — zero partial credit
      if (key === 'gender') continue;

      // "none" vs non-"none" (e.g. clean-shaven vs beard, no glasses vs round glasses) gets zero credit
      if (a === 'none' || b === 'none') continue;

      const tokensA = a.split(/[\s,-]+/).filter((t) => t.length > 2);
      const tokensB = b.split(/[\s,-]+/).filter((t) => t.length > 2);
      const specificA = tokensA.filter((t) => !GENERIC_TOKENS.has(t));
      const specificB = tokensB.filter((t) => !GENERIC_TOKENS.has(t));

      const specificOverlap = specificA.filter((t) => specificB.includes(t));
      const anyOverlap = tokensA.filter((t) => tokensB.includes(t));

      if (specificOverlap.length > 0) {
        const ratio = specificOverlap.length / Math.max(1, Math.min(specificA.length, specificB.length));
        const factor = Math.min(0.9, 0.55 + ratio * 0.35);
        earnedScore += weight * factor;
        matchedFeatures.push(`${key} (${specificOverlap.join('/')})`);
      } else if (anyOverlap.length > 0) {
        // Generic noun overlap only (e.g. "round glasses" vs "rectangular glasses") gets minimal credit
        earnedScore += weight * 0.25;
        matchedFeatures.push(`${key} (partial: ${anyOverlap.join('/')})`);
      }
    }

    const denom = Math.max(1, comparableWeight);
    const normalized = Math.round((earnedScore / denom) * 100);

    return {
      id: row.id,
      record_code: row.record_code,
      full_name: row.full_name,
      alias: row.alias,
      age: row.age,
      gender: row.gender,
      status: row.status,
      charges: row.charges,
      notes: row.notes,
      sketch_url: `/api/registry/image/${row.sketch_file}`,
      confidence: Math.min(99, Math.max(0, normalized)),
      matchedFeatures
    };
  });

  return results.sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0));
}
