import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function norm(val) {
  return String(val || '').toLowerCase().trim();
}

/**
 * OpenCV-equivalent RGB -> Graphite Pencil Sketch conversion using Sharp:
 * 1. Resize & crop bottom margin (removes remote model corner badge)
 * 2. Force true 1-channel b-w grayscale buffer (prevents multi-channel scanline striping)
 * 3. Invert and apply Gaussian blur
 * 4. Color-dodge blend (gray / (255 - blurred) * 255)
 * 5. Normalize contrast for crisp forensic sketch lines
 */
export async function applyPencilSketchFilter(inputBuffer) {
  const base = sharp(inputBuffer)
    .rotate()
    .resize(768, 924, { fit: 'cover', position: 'attention' })
    .extract({ left: 0, top: 0, width: 768, height: 896 });

  const grayBuf = await base
    .clone()
    .removeAlpha()
    .toColourspace('b-w')
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = grayBuf.info;
  let src = grayBuf.data;

  // Guarantee 1-channel luminance buffer across all libvips/OS builds
  if (channels !== 1) {
    const mono = Buffer.alloc(width * height);
    for (let p = 0; p < width * height; p++) {
      const idx = p * channels;
      mono[p] = Math.round(0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2]);
    }
    src = mono;
  }

  const blurredInvBuf = await sharp(src, { raw: { width, height, channels: 1 } })
    .negate()
    .blur(14)
    .raw()
    .toBuffer({ resolveWithObject: true });

  const inv = blurredInvBuf.data;
  const invChannels = blurredInvBuf.info.channels;
  const out = Buffer.alloc(width * height);

  for (let i = 0; i < width * height; i++) {
    const g = src[i];
    const b = inv[i * invChannels];
    const denom = Math.max(1, 255 - b);
    const dodged = Math.min(255, Math.round((g * 255) / denom));
    // Blend 68% graphite dodge + 32% original tonal luminance to preserve beard/eye shading
    const blended = Math.round(dodged * 0.68 + g * 0.32);
    out[i] = Math.max(14, Math.min(250, Math.round(Math.pow(blended / 255, 1.18) * 248)));
  }

  return sharp(out, { raw: { width, height, channels: 1 } })
    .toColourspace('srgb')
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/**
 * Renders an official Crime Branch Forensic Evidence Sheet PNG wrapping the sketch.
 */
export async function renderCaseEvidenceSheet(sketchBuffer, meta = {}) {
  const W = 900;
  const H = 1120;
  const caseCode = escapeXml(meta.caseCode || 'CASE-UNASSIGNED');
  const timestamp = escapeXml(meta.createdAt || new Date().toISOString());
  const engine = escapeXml(meta.modelLabel || meta.engine || 'CRISYS Composite');
  const seed = escapeXml(String(meta.seed ?? 0));
  const promptText = escapeXml((meta.promptUsed || '').slice(0, 175));

  const resizedSketch = await sharp(sketchBuffer)
    .resize(680, 790, { fit: 'contain', background: { r: 244, g: 245, b: 247, alpha: 1 } })
    .png()
    .toBuffer();

  const headerSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect width="${W}" height="${H}" fill="#F4F6F9"/>
    <rect x="28" y="28" width="${W - 56}" height="${H - 56}" fill="#FFFFFF" stroke="#0F1F38" stroke-width="2"/>
    <rect x="28" y="28" width="${W - 56}" height="78" fill="#0F1F38"/>
    <text x="52" y="62" fill="#FFFFFF" font-family="Segoe UI, Arial, sans-serif" font-size="20" font-weight="700" letter-spacing="1.5">CRISYS // FORENSIC COMPOSITE EVIDENCE SHEET</text>
    <text x="52" y="88" fill="#CBD5E1" font-family="Consolas, monospace" font-size="12">CRIMINAL RECOGNITION &amp; IDENTIFICATION SYSTEM — OFFICIAL USE ONLY</text>
    <text x="${W - 52}" y="62" text-anchor="end" fill="#FBBF24" font-family="Consolas, monospace" font-size="13" font-weight="700">${caseCode}</text>
    <text x="${W - 52}" y="86" text-anchor="end" fill="#94A3B8" font-family="Consolas, monospace" font-size="11">SEED: ${seed}</text>

    <rect x="108" y="128" width="684" height="794" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.5"/>

    <rect x="52" y="942" width="${W - 104}" height="126" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
    <text x="68" y="968" fill="#0F1F38" font-family="Consolas, monospace" font-size="12" font-weight="700">ENGINE: ${engine}   |   GENERATED: ${timestamp}</text>
    <text x="68" y="994" fill="#334155" font-family="Segoe UI, Arial, sans-serif" font-size="12">FORENSIC DESCRIPTOR SUMMARY:</text>
    <text x="68" y="1018" fill="#475569" font-family="Consolas, monospace" font-size="11">${promptText.slice(0, 92)}</text>
    <text x="68" y="1038" fill="#475569" font-family="Consolas, monospace" font-size="11">${promptText.slice(92, 184)}</text>
    <text x="68" y="1060" fill="#64748B" font-family="Segoe UI, Arial, sans-serif" font-size="10">DISCLAIMER: AI-assisted investigative composite for law enforcement &amp; academic verification only. Not standalone biometric proof.</text>
  </svg>`;

  const sheetBase = new Resvg(headerSvg, { fitTo: { mode: 'width', value: W } }).render().asPng();
  return sharp(sheetBase)
    .composite([{ input: resizedSketch, top: 130, left: 110 }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

function escapeXml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Local Anatomical Forensic Composite Sketch Generator (CRISYS Forensic Engine v2)
 * Zero-latency deterministic + seeded-variation vector-to-graphite renderer.
 */
export async function renderForensicSketchPng(attributes = {}, seed = 104729, options = {}) {
  const rng = mulberry32(seed);
  const W = 768;
  const H = 896;
  const cx = W / 2 + (rng() - 0.5) * 8;
  const cy = 435 + (rng() - 0.5) * 6;

  const gender = norm(attributes.gender);
  const isFemale = gender.includes('female') || gender.includes('woman') || gender.includes('girl');
  const faceType = norm(attributes.faceType);
  const eyeType = norm(attributes.eyeType);
  const eyebrows = norm(attributes.eyebrows);
  const noseShape = norm(attributes.noseShape);
  const mouthType = norm(attributes.mouthType);
  const hairStyle = norm(attributes.hairStyle);
  const hairColor = norm(attributes.hairColor);
  const facialHair = norm(attributes.facialHair);
  const glasses = norm(attributes.glasses);
  const skinTone = norm(attributes.skinTone);
  const ageGroup = norm(attributes.ageGroup);
  const expression = norm(attributes.expression);
  const misc = norm(attributes.misc);

  // Subtle geometric variations from seed so Retry produces distinct composite candidates
  const jawWidthVar = (rng() - 0.5) * 10;
  const faceLenVar = (rng() - 0.5) * 10;
  const eyeGapVar = (rng() - 0.5) * 6;
  const hatchOffset = Math.round(rng() * 14);
  const pencilDarkness = 0.88 + rng() * 0.18;

  // Skin graphite shading density (kept clearly sketch-like in all tones)
  let baseTone = '#E9EAEC';
  let midShadow = '#C5C8CE';
  let deepShadow = '#8B909A';
  if (skinTone.includes('ebony') || skinTone.includes('deep') || skinTone.includes('dark')) {
    baseTone = '#C6C8CE';
    midShadow = '#989CA5';
    deepShadow = '#5C616B';
  } else if (skinTone.includes('tan') || skinTone.includes('olive') || skinTone.includes('brown') || skinTone.includes('medium')) {
    baseTone = '#DCDEE2';
    midShadow = '#B2B6BE';
    deepShadow = '#767B85';
  }

  // Hair graphite ink
  let hairInk = '#2B2F36';
  let hairHighlight = '#595F6B';
  if (hairColor.includes('blonde') || hairColor.includes('light')) {
    hairInk = '#6B707B';
    hairHighlight = '#A3A8B2';
  } else if (hairColor.includes('gray') || hairColor.includes('silver') || hairColor.includes('salt')) {
    hairInk = '#525761';
    hairHighlight = '#9EA3AE';
  } else if (hairColor.includes('brown') || hairColor.includes('auburn')) {
    hairInk = '#353942';
    hairHighlight = '#686E7A';
  }

  // Face proportions
  let halfW = (isFemale ? 142 : 154) + jawWidthVar;
  let jawW = isFemale ? 104 : 122;
  let chinY = cy + 206 + faceLenVar;
  const topY = cy - 208;

  if (faceType.includes('round')) {
    halfW += 16;
    jawW += 20;
    chinY -= 12;
  } else if (faceType.includes('square') || faceType.includes('angular') || faceType.includes('chiseled')) {
    halfW += 6;
    jawW += 22;
  } else if (faceType.includes('heart')) {
    halfW += 4;
    jawW -= 14;
  } else if (faceType.includes('long') || faceType.includes('thin')) {
    halfW -= 10;
    jawW -= 10;
    chinY += 14;
  }

  const facePath = `
    M ${cx - halfW} ${cy - 30}
    C ${cx - halfW - 6} ${cy - 145}, ${cx - halfW * 0.65} ${topY}, ${cx} ${topY}
    C ${cx + halfW * 0.65} ${topY}, ${cx + halfW + 6} ${cy - 145}, ${cx + halfW} ${cy - 30}
    C ${cx + halfW} ${cy + 58}, ${cx + jawW} ${cy + 148}, ${cx + 26} ${chinY - 4}
    Q ${cx} ${chinY + 8}, ${cx - 26} ${chinY - 4}
    C ${cx - jawW} ${cy + 148}, ${cx - halfW} ${cy + 58}, ${cx - halfW} ${cy - 30} Z
  `;

  // Eyes geometry
  const eyeY = cy - 28;
  const eyeSep = 66 + eyeGapVar;
  const isSurprised = expression.includes('surpris') || expression.includes('startl') || mouthType.includes('surpris');
  const isMonolid = eyeType.includes('monolid');
  const isRoundEye = eyeType.includes('round') || eyeType.includes('large') || isSurprised;
  const isNarrow = eyeType.includes('narrow') || eyeType.includes('hooded') || eyeType.includes('deep');

  const eyeW = isRoundEye ? 31 : 33;
  const eyeH = isSurprised ? 17 : isRoundEye ? 15 : isNarrow ? 10 : 12.5;
  const hasLashes = isFemale || eyeType.includes('eyelash');

  function renderEye(side) {
    const ex = cx + side * eyeSep;
    const innerX = ex - side * eyeW;
    const outerX = ex + side * eyeW;
    const tilt = eyeType.includes('almond') ? -3 : 0;
    const upperCtrlY = eyeY - eyeH * 1.45;
    const lowerCtrlY = eyeY + eyeH * 1.25;
    const irisR = isSurprised ? 9.5 : 10.5;
    return `
      <g opacity="${pencilDarkness}">
        <!-- Eye socket graphite shading -->
        <ellipse cx="${ex}" cy="${eyeY - 4}" rx="${eyeW + 10}" ry="${eyeH + 10}" fill="url(#socketShade)" opacity="0.55"/>
        <!-- Sclera -->
        <path d="M ${innerX} ${eyeY + 2} Q ${ex} ${upperCtrlY}, ${outerX} ${eyeY + tilt} Q ${ex} ${lowerCtrlY}, ${innerX} ${eyeY + 2} Z"
              fill="#F2F3F5" stroke="#22252A" stroke-width="2.1"/>
        <!-- Upper eyelid crease -->
        ${!isMonolid ? `<path d="M ${innerX + side * 3} ${eyeY - eyeH * 0.6} Q ${ex} ${upperCtrlY - 6}, ${outerX - side * 2} ${eyeY + tilt - 5}" fill="none" stroke="#4B505A" stroke-width="1.3" opacity="0.8"/>` : ''}
        <!-- Iris & Pupil -->
        <circle cx="${ex}" cy="${eyeY - 0.5}" r="${irisR}" fill="#3D414A" stroke="#181A1E" stroke-width="1.4"/>
        <circle cx="${ex}" cy="${eyeY - 0.5}" r="${irisR * 0.48}" fill="#141619"/>
        <circle cx="${ex - 3}" cy="${eyeY - 3.5}" r="2.6" fill="#F8FAFC" opacity="0.9"/>
        <!-- Upper lash line -->
        <path d="M ${innerX} ${eyeY + 2} Q ${ex} ${upperCtrlY}, ${outerX} ${eyeY + tilt}" fill="none" stroke="#181A1E" stroke-width="${hasLashes ? 3.2 : 2.5}" stroke-linecap="round"/>
        ${hasLashes ? `
          <path d="M ${outerX - side * 4} ${eyeY + tilt - 1} l ${side * 6} -4 M ${outerX - side * 9} ${eyeY + tilt - 3} l ${side * 5} -4.5 M ${outerX - side * 14} ${eyeY + tilt - 4} l ${side * 4} -4" stroke="#181A1E" stroke-width="1.3" stroke-linecap="round"/>
        ` : ''}
      </g>
    `;
  }

  // Eyebrows
  function renderBrow(side) {
    const bx = cx + side * eyeSep;
    const browRaise = isSurprised ? -11 : 0;
    const by = eyeY - 26 + browRaise;
    const isThinArch = eyebrows.includes('thin') || eyebrows.includes('arched') || isFemale;
    const isBushy = eyebrows.includes('bushy') || eyebrows.includes('thick');
    const thickness = isBushy ? 7.5 : isThinArch ? 3.4 : 5.2;
    const archH = isThinArch ? 11 : isSurprised ? 12 : 6;
    const innerX = bx - side * 34;
    const outerX = bx + side * 38;
    const peakX = bx + side * 10;
    return `
      <path d="M ${innerX} ${by + 2} Q ${peakX} ${by - archH}, ${outerX} ${by + 4}"
            fill="none" stroke="${hairInk}" stroke-width="${thickness}" stroke-linecap="round" opacity="0.88"/>
      <path d="M ${innerX + side * 2} ${by + 1} Q ${peakX} ${by - archH + 1}, ${outerX - side * 3} ${by + 3}"
            fill="none" stroke="#181A1E" stroke-width="1.2" stroke-dasharray="3 2" opacity="0.65"/>
    `;
  }

  // Nose
  const noseTopY = eyeY + 4;
  const noseTipY = cy + 56;
  const isBroadNose = noseShape.includes('broad') || noseShape.includes('flat') || noseShape.includes('wide');
  const isButtonNose = noseShape.includes('button') || noseShape.includes('small');
  const isAquiline = noseShape.includes('aquiline') || noseShape.includes('hook');
  const noseW = isBroadNose ? 28 : isButtonNose ? 17 : 21;

  const noseSvg = `
    <g opacity="0.9">
      <!-- Bridge shadow -->
      <path d="M ${cx - 10} ${noseTopY} Q ${cx - 12} ${cy + 16}, ${cx - noseW + 4} ${noseTipY - 8}" fill="none" stroke="#646A75" stroke-width="2.2" opacity="0.55"/>
      <path d="M ${cx + 9} ${noseTopY + 4} Q ${cx + 11} ${cy + 18}, ${cx + noseW - 5} ${noseTipY - 10}" fill="none" stroke="#858B96" stroke-width="1.4" opacity="0.38"/>
      ${isAquiline ? `<path d="M ${cx - 2} ${noseTopY + 12} Q ${cx + 4} ${cy + 20}, ${cx} ${noseTipY - 2}" fill="none" stroke="#4A4F59" stroke-width="1.6" opacity="0.6"/>` : ''}
      <!-- Tip & nostrils -->
      <path d="M ${cx - noseW} ${noseTipY - 4} Q ${cx - noseW - 5} ${noseTipY + 6}, ${cx - noseW + 8} ${noseTipY + 6} Q ${cx} ${noseTipY + 11}, ${cx + noseW - 8} ${noseTipY + 6} Q ${cx + noseW + 5} ${noseTipY + 6}, ${cx + noseW} ${noseTipY - 4}"
            fill="none" stroke="#22252A" stroke-width="2.2" stroke-linecap="round"/>
      <!-- Nostrils -->
      <ellipse cx="${cx - noseW * 0.56}" cy="${noseTipY + 4}" rx="5.5" ry="2.8" fill="#2A2E35"/>
      <ellipse cx="${cx + noseW * 0.56}" cy="${noseTipY + 4}" rx="5.5" ry="2.8" fill="#2A2E35"/>
      <!-- Tip highlight -->
      <ellipse cx="${cx}" cy="${noseTipY - 3}" rx="${isButtonNose ? 6 : 8}" ry="4.5" fill="#F1F2F4" opacity="0.5"/>
    </g>
  `;

  // Mouth / Lips
  const mouthY = cy + 112;
  const mouthW = mouthType.includes('wide') ? 48 : mouthType.includes('small') ? 32 : 40;
  const isSmiling = mouthType.includes('smil') || expression.includes('calm') || expression.includes('serene');
  const isOpen = isSurprised || mouthType.includes('open');
  const isFullLips = mouthType.includes('full') || isFemale;
  const smileDelta = isSmiling ? -5 : expression.includes('stern') || mouthType.includes('stern') ? 4 : 0;
  const upperLipH = isFullLips ? 9 : 6;
  const lowerLipH = isFullLips ? 12 : 8;

  const mouthSvg = isOpen
    ? `
      <g>
        <path d="M ${cx - mouthW * 0.85} ${mouthY} Q ${cx - 12} ${mouthY - upperLipH}, ${cx} ${mouthY - upperLipH + 3} Q ${cx + 12} ${mouthY - upperLipH}, ${cx + mouthW * 0.85} ${mouthY}
                 Q ${cx} ${mouthY + 18}, ${cx - mouthW * 0.85} ${mouthY} Z"
              fill="#2B2E34" stroke="#1E2024" stroke-width="2"/>
        <path d="M ${cx - mouthW * 0.5} ${mouthY + 17} Q ${cx} ${mouthY + 23}, ${cx + mouthW * 0.5} ${mouthY + 17}" fill="none" stroke="#454A54" stroke-width="2"/>
      </g>
    `
    : `
      <g>
        <!-- Upper lip -->
        <path d="M ${cx - mouthW} ${mouthY + smileDelta} Q ${cx - 14} ${mouthY - upperLipH}, ${cx} ${mouthY - upperLipH + 3} Q ${cx + 14} ${mouthY - upperLipH}, ${cx + mouthW} ${mouthY + smileDelta}
                 Q ${cx} ${mouthY + 3}, ${cx - mouthW} ${mouthY + smileDelta} Z"
              fill="#A5AAB4" stroke="#22252A" stroke-width="1.6" opacity="0.82"/>
        <!-- Lip line -->
        <path d="M ${cx - mouthW - 2} ${mouthY + smileDelta} Q ${cx} ${mouthY + 4 - smileDelta * 0.4}, ${cx + mouthW + 2} ${mouthY + smileDelta}"
              fill="none" stroke="#1B1D21" stroke-width="2.4" stroke-linecap="round"/>
        <!-- Lower lip & chin shadow -->
        <path d="M ${cx - mouthW * 0.78} ${mouthY + 3} Q ${cx} ${mouthY + lowerLipH + 4}, ${cx + mouthW * 0.78} ${mouthY + 3}"
              fill="#B6BAC3" stroke="#3B404A" stroke-width="1.5" opacity="0.72"/>
        <path d="M ${cx - 16} ${mouthY + lowerLipH + 10} Q ${cx} ${mouthY + lowerLipH + 14}, ${cx + 16} ${mouthY + lowerLipH + 10}"
              fill="none" stroke="#6B707C" stroke-width="1.8" opacity="0.5"/>
      </g>
    `;

  // Age lines
  const isOlder = ageGroup.includes('40') || ageGroup.includes('50') || ageGroup.includes('60') || ageGroup.includes('middle') || ageGroup.includes('elder') || ageGroup.includes('senior');
  const is30s = ageGroup.includes('30');
  const ageLinesSvg = isOlder || is30s
    ? `
      <g stroke="#5B606B" fill="none" opacity="${isOlder ? 0.55 : 0.28}">
        <path d="M ${cx - 46} ${cy - 72} Q ${cx - 24} ${cy - 32}, ${cx - 56} ${mouthY + 12}" stroke-width="1.6"/>
        <path d="M ${cx + 46} ${cy - 72} Q ${cx + 24} ${cy - 32}, ${cx + 56} ${mouthY + 12}" stroke-width="1.6"/>
        ${isOlder ? `
          <path d="M ${cx - 72} ${topY + 62} Q ${cx} ${topY + 54}, ${cx + 72} ${topY + 62}" stroke-width="1.3"/>
          <path d="M ${cx - 60} ${topY + 78} Q ${cx} ${topY + 72}, ${cx + 60} ${topY + 78}" stroke-width="1.2"/>
          <path d="M ${cx - eyeSep - 38} ${eyeY - 2} l -12 -4 M ${cx - eyeSep - 38} ${eyeY + 4} l -13 2" stroke-width="1.1"/>
          <path d="M ${cx + eyeSep + 38} ${eyeY - 2} l 12 -4 M ${cx + eyeSep + 38} ${eyeY + 4} l 13 2" stroke-width="1.1"/>
        ` : ''}
      </g>
    `
    : '';

  // Facial Hair
  let facialHairSvg = '';
  if (facialHair && !facialHair.includes('none') && !facialHair.includes('clean')) {
    if (facialHair.includes('mustache') && !facialHair.includes('beard')) {
      facialHairSvg = `
        <path d="M ${cx - 44} ${mouthY - 2} Q ${cx - 18} ${mouthY - 14}, ${cx} ${mouthY - 9} Q ${cx + 18} ${mouthY - 14}, ${cx + 44} ${mouthY - 2}
                 Q ${cx + 22} ${mouthY - 3}, ${cx} ${mouthY - 4} Q ${cx - 22} ${mouthY - 3}, ${cx - 44} ${mouthY - 2} Z"
              fill="${hairInk}" opacity="0.82"/>
      `;
    } else if (facialHair.includes('goatee')) {
      facialHairSvg = `
        <path d="M ${cx - 44} ${mouthY + 10} Q ${cx - 38} ${chinY + 4}, ${cx} ${chinY + 10} Q ${cx + 38} ${chinY + 4}, ${cx + 44} ${mouthY + 10}
                 Q ${cx} ${mouthY + 24}, ${cx - 44} ${mouthY + 10} Z"
              fill="${hairInk}" opacity="0.72"/>
      `;
    } else {
      const beardOpacity = facialHair.includes('stubble') ? 0.35 : facialHair.includes('heavy') ? 0.85 : 0.66;
      const skipMustache =
        facialHair.includes('without mustache') ||
        facialHair.includes('no mustache') ||
        facialHair.includes('chinstrap');
      facialHairSvg = `
        <g opacity="${beardOpacity}">
          <path d="M ${cx - halfW + 4} ${cy + 14}
                   C ${cx - halfW + 2} ${cy + 85}, ${cx - jawW + 2} ${cy + 155}, ${cx - 28} ${chinY + 6}
                   Q ${cx} ${chinY + 16}, ${cx + 28} ${chinY + 6}
                   C ${cx + jawW - 2} ${cy + 155}, ${cx + halfW - 2} ${cy + 85}, ${cx + halfW - 4} ${cy + 14}
                   C ${cx + halfW - 22} ${cy + 75}, ${cx + 68} ${mouthY - 14}, ${cx + 36} ${mouthY - 12}
                   Q ${cx} ${mouthY - 15}, ${cx - 36} ${mouthY - 12}
                   C ${cx - 68} ${mouthY - 14}, ${cx - halfW + 22} ${cy + 75}, ${cx - halfW + 4} ${cy + 14} Z"
                fill="url(#beardHatch)" stroke="${hairInk}" stroke-width="1.5"/>
          ${!skipMustache ? `<path d="M ${cx - 42} ${mouthY - 3} Q ${cx} ${mouthY - 14}, ${cx + 42} ${mouthY - 3} Q ${cx} ${mouthY - 5}, ${cx - 42} ${mouthY - 3} Z" fill="${hairInk}"/>` : ''}
        </g>
      `;
    }
  }

  // Hair rendering
  let hairSvg = '';
  if (hairStyle.includes('bald') || hairStyle.includes('shaved')) {
    hairSvg = `
      <ellipse cx="${cx - 24}" cy="${topY + 42}" rx="34" ry="14" fill="#F8FAFC" opacity="0.45"/>
    `;
  } else if (hairStyle.includes('afro') || hairStyle.includes('curl')) {
    const curls = [];
    for (let a = 0; a < 22; a++) {
      const ang = Math.PI + (a / 21) * Math.PI;
      const rx = cx + Math.cos(ang) * (halfW + 18) + (rng() - 0.5) * 8;
      const ry = cy - 42 + Math.sin(ang) * 188 + (rng() - 0.5) * 8;
      const r = 24 + rng() * 12;
      curls.push(`<circle cx="${rx.toFixed(1)}" cy="${ry.toFixed(1)}" r="${r.toFixed(1)}" fill="${hairInk}" stroke="#16181D" stroke-width="1.2"/>`);
    }
    hairSvg = `
      <g opacity="0.94">
        <path d="M ${cx - halfW - 14} ${cy - 30} C ${cx - halfW - 35} ${topY - 35}, ${cx + halfW + 35} ${topY - 35}, ${cx + halfW + 14} ${cy - 30}
                 Q ${cx + halfW - 10} ${topY + 48}, ${cx} ${topY + 44} Q ${cx - halfW + 10} ${topY + 48}, ${cx - halfW - 14} ${cy - 30} Z"
              fill="${hairInk}"/>
        ${curls.join('\n')}
      </g>
    `;
  } else if (hairStyle.includes('long') || (hairStyle.includes('medium') && hairStyle.includes('wavy'))) {
    const isLong = hairStyle.includes('long');
    const bottomHairY = isLong ? cy + 250 : cy + 160;
    const waveOffset = hairStyle.includes('wavy') ? 22 : 6;
    hairSvg = `
      <g opacity="0.93">
        <!-- Back & side hair volume -->
        <path d="M ${cx - halfW - 22} ${cy - 20}
                 C ${cx - halfW - 32} ${topY - 18}, ${cx} ${topY - 34}, ${cx + halfW + 32} ${topY - 18}
                 C ${cx + halfW + 42} ${cy + 40}, ${cx + halfW + 38} ${bottomHairY - 40}, ${cx + halfW + 24} ${bottomHairY}
                 L ${cx + jawW + 4} ${bottomHairY - 18}
                 C ${cx + halfW + 6} ${cy + 65}, ${cx + halfW + 2} ${cy - 40}, ${cx + halfW - 12} ${topY + 56}
                 Q ${cx - 28} ${topY + 34}, ${cx - halfW + 10} ${topY + 62}
                 C ${cx - halfW - 2} ${cy - 40}, ${cx - halfW - 6} ${cy + 65}, ${cx - jawW - 4} ${bottomHairY - 18}
                 L ${cx - halfW - 24} ${bottomHairY}
                 C ${cx - halfW - 38} ${bottomHairY - 40}, ${cx - halfW - 42} ${cy + 40}, ${cx - halfW - 22} ${cy - 20} Z"
              fill="${hairInk}" stroke="#15171B" stroke-width="1.8"/>
        <!-- Side-parted wave strands -->
        <path d="M ${cx - 44} ${topY + 18} Q ${cx + 35} ${topY + 12}, ${cx + halfW + 12} ${cy - 35}" fill="none" stroke="${hairHighlight}" stroke-width="3" opacity="0.65"/>
        <path d="M ${cx - 52} ${topY + 28} Q ${cx - halfW - 10} ${cy + 20}, ${cx - halfW - waveOffset} ${bottomHairY - 40}" fill="none" stroke="${hairHighlight}" stroke-width="2.5" opacity="0.55"/>
        <path d="M ${cx + 42} ${topY + 24} Q ${cx + halfW + 16} ${cy + 28}, ${cx + halfW + waveOffset} ${bottomHairY - 35}" fill="none" stroke="${hairHighlight}" stroke-width="2.5" opacity="0.55"/>
      </g>
    `;
  } else if (hairStyle.includes('buzz') || hairStyle.includes('crop')) {
    hairSvg = `
      <g opacity="0.9">
        <path d="M ${cx - halfW + 3} ${cy - 44}
                 C ${cx - halfW + 2} ${topY + 18}, ${cx - 72} ${topY + 4}, ${cx} ${topY + 2}
                 C ${cx + 72} ${topY + 4}, ${cx + halfW - 2} ${topY + 18}, ${cx + halfW - 3} ${cy - 44}
                 Q ${cx + halfW - 14} ${topY + 42}, ${cx} ${topY + 40}
                 Q ${cx - halfW + 14} ${topY + 42}, ${cx - halfW + 3} ${cy - 44} Z"
              fill="${hairInk}" stroke="#15171B" stroke-width="1.3"/>
        <path d="M ${cx - halfW + 16} ${topY + 24} Q ${cx} ${topY + 12}, ${cx + halfW - 16} ${topY + 24}"
              fill="none" stroke="${hairHighlight}" stroke-width="1.5" stroke-dasharray="2 3" opacity="0.65"/>
      </g>
    `;
  } else if (hairStyle.includes('receding')) {
    hairSvg = `
      <g opacity="0.9">
        <path d="M ${cx - halfW + 4} ${cy - 45}
                 C ${cx - halfW + 2} ${topY + 32}, ${cx - 66} ${topY + 26}, ${cx - 28} ${topY + 48}
                 Q ${cx} ${topY + 38}, ${cx + 28} ${topY + 48}
                 C ${cx + 66} ${topY + 26}, ${cx + halfW - 2} ${topY + 32}, ${cx + halfW - 4} ${cy - 45}
                 C ${cx + halfW - 16} ${topY + 58}, ${cx - halfW + 16} ${topY + 58}, ${cx - halfW + 4} ${cy - 45} Z"
              fill="${hairInk}"/>
      </g>
    `;
  } else {
    // Classic short / fade / wavy top flowing right
    const topHeight = hairStyle.includes('fade') || hairStyle.includes('wavy') ? 46 : 28;
    const flowX = hairStyle.includes('right') ? 24 : 0;
    hairSvg = `
      <g opacity="0.93">
        <path d="M ${cx - halfW + 2} ${cy - 36}
                 C ${cx - halfW - 12} ${topY + 12}, ${cx - 88} ${topY - topHeight}, ${cx + flowX} ${topY - topHeight + 4}
                 C ${cx + 96} ${topY - topHeight + 8}, ${cx + halfW + 12} ${topY + 12}, ${cx + halfW - 2} ${cy - 36}
                 Q ${cx + halfW - 18} ${topY + 48}, ${cx} ${topY + 46}
                 Q ${cx - halfW + 18} ${topY + 48}, ${cx - halfW + 2} ${cy - 36} Z"
              fill="${hairInk}" stroke="#15171B" stroke-width="1.6"/>
        <path d="M ${cx - 65} ${topY + 6} Q ${cx + flowX} ${topY - topHeight + 16}, ${cx + 76} ${topY + 10}" fill="none" stroke="${hairHighlight}" stroke-width="2.4" opacity="0.6"/>
        <path d="M ${cx - 48} ${topY + 18} Q ${cx + 12} ${topY - 4}, ${cx + 64} ${topY + 22}" fill="none" stroke="${hairHighlight}" stroke-width="2" opacity="0.45"/>
      </g>
    `;
  }

  // Glasses — strictly render ONLY when positive eyewear descriptor is present
  let glassesSvg = '';
  const hasGlasses =
    Boolean(glasses) &&
    !['none', 'no', 'null', 'undefined', 'n/a'].includes(glasses) &&
    !/\b(no|none|without|remove|bare)\b/.test(glasses);

  if (hasGlasses) {
    const isRound = glasses.includes('round');
    const isThick = glasses.includes('thick') || glasses.includes('black');
    const isDark = glasses.includes('sun');
    const strokeW = isThick ? 6.2 : 3.2;
    const lensFill = isDark ? 'rgba(24,27,32,0.78)' : 'rgba(255,255,255,0.16)';
    if (isRound) {
      glassesSvg = `
        <g stroke="#181A1F" stroke-width="${strokeW}" fill="${lensFill}">
          <circle cx="${cx - eyeSep}" cy="${eyeY}" r="39"/>
          <circle cx="${cx + eyeSep}" cy="${eyeY}" r="39"/>
          <path d="M ${cx - eyeSep + 39} ${eyeY - 4} Q ${cx} ${eyeY - 12}, ${cx + eyeSep - 39} ${eyeY - 4}" fill="none"/>
          <line x1="${cx - eyeSep - 39}" y1="${eyeY - 4}" x2="${cx - halfW + 2}" y2="${eyeY - 10}"/>
          <line x1="${cx + eyeSep + 39}" y1="${eyeY - 4}" x2="${cx + halfW - 2}" y2="${eyeY - 10}"/>
        </g>
      `;
    } else {
      glassesSvg = `
        <g stroke="#181A1F" stroke-width="${strokeW}" fill="${lensFill}">
          <rect x="${cx - eyeSep - 44}" y="${eyeY - 26}" width="88" height="50" rx="8"/>
          <rect x="${cx + eyeSep - 44}" y="${eyeY - 26}" width="88" height="50" rx="8"/>
          <line x1="${cx - eyeSep + 44}" y1="${eyeY - 6}" x2="${cx + eyeSep - 44}" y2="${eyeY - 6}"/>
          <line x1="${cx - eyeSep - 44}" y1="${eyeY - 8}" x2="${cx - halfW}" y2="${eyeY - 12}"/>
          <line x1="${cx + eyeSep + 44}" y1="${eyeY - 8}" x2="${cx + halfW}" y2="${eyeY - 12}"/>
        </g>
      `;
    }
  }

  // Distinguishing Marks (scar / mole / freckles)
  let marksSvg = '';
  if (misc.includes('scar')) {
    marksSvg += `<path d="M ${cx + 58} ${cy + 26} l 18 32 M ${cx + 62} ${cy + 36} l 6 -3 M ${cx + 68} ${cy + 46} l 6 -3" stroke="#474C57" stroke-width="2" stroke-linecap="round"/>`;
  }
  if (misc.includes('mole')) {
    marksSvg += `<circle cx="${cx - 56}" cy="${mouthY - 14}" r="3.2" fill="#23262C"/>`;
  }
  if (misc.includes('freckle')) {
    marksSvg += `
      <g fill="#616670" opacity="0.65">
        <circle cx="${cx - 52}" cy="${cy + 22}" r="1.4"/><circle cx="${cx - 64}" cy="${cy + 28}" r="1.3"/>
        <circle cx="${cx + 52}" cy="${cy + 22}" r="1.4"/><circle cx="${cx + 64}" cy="${cy + 28}" r="1.3"/>
      </g>
    `;
  }

  const showWatermark = options.showWatermark !== false;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <radialGradient id="paperBg" cx="50%" cy="45%" r="65%">
        <stop offset="0%" stop-color="#F6F7F8"/>
        <stop offset="100%" stop-color="#E2E5EA"/>
      </radialGradient>
      <radialGradient id="faceGrad" cx="46%" cy="38%" r="60%">
        <stop offset="0%" stop-color="${baseTone}"/>
        <stop offset="72%" stop-color="${midShadow}"/>
        <stop offset="100%" stop-color="${deepShadow}"/>
      </radialGradient>
      <radialGradient id="socketShade" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#6B707B" stop-opacity="0.6"/>
        <stop offset="100%" stop-color="#6B707B" stop-opacity="0"/>
      </radialGradient>
      <pattern id="crossHatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(${32 + hatchOffset})">
        <line x1="0" y1="0" x2="0" y2="12" stroke="#454A54" stroke-width="0.9" opacity="0.22"/>
        <line x1="0" y1="6" x2="12" y2="6" stroke="#454A54" stroke-width="0.6" opacity="0.14"/>
      </pattern>
      <pattern id="beardHatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(${18 + hatchOffset})">
        <line x1="0" y1="0" x2="2" y2="7" stroke="${hairInk}" stroke-width="1.3"/>
        <circle cx="5" cy="3" r="0.9" fill="${hairInk}"/>
      </pattern>
    </defs>

    <!-- Archival paper base -->
    <rect width="${W}" height="${H}" fill="url(#paperBg)"/>
    <rect x="20" y="20" width="${W - 40}" height="${H - 40}" fill="none" stroke="#94A3B8" stroke-width="1" opacity="0.6"/>

    <!-- Forensic calibration ticks -->
    <g stroke="#64748B" stroke-width="1" opacity="0.45">
      ${[160, 240, 320, 400, 480, 560, 640, 720]
        .map((y) => `<line x1="20" y1="${y}" x2="34" y2="${y}"/><line x1="${W - 34}" y1="${y}" x2="${W - 20}" y2="${y}"/>`)
        .join('')}
    </g>

    <!-- Neck & Shoulders Silhouette -->
    <g>
      <path d="M ${cx - 64} ${chinY - 26} L ${cx - 72} ${chinY + 86} L ${cx - 246} ${chinY + 135} L ${cx - 265} ${H - 22} L ${cx + 265} ${H - 22} L ${cx + 246} ${chinY + 135} L ${cx + 72} ${chinY + 86} L ${cx + 64} ${chinY - 26} Z"
            fill="#D0D4DC" stroke="#2D3139" stroke-width="2"/>
      <!-- Under-chin cast shadow -->
      <path d="M ${cx - 64} ${chinY - 22} Q ${cx} ${chinY + 46}, ${cx + 64} ${chinY - 22} L ${cx + 68} ${chinY + 24} Q ${cx} ${chinY + 62}, ${cx - 68} ${chinY + 24} Z"
            fill="#666C77" opacity="0.52"/>
      <!-- Shirt collar lines -->
      <path d="M ${cx - 74} ${chinY + 84} L ${cx - 18} ${chinY + 138} M ${cx + 74} ${chinY + 84} L ${cx + 18} ${chinY + 138}"
            stroke="#2D3139" stroke-width="2.2" fill="none"/>
    </g>

    <!-- Ears -->
    <path d="M ${cx - halfW + 4} ${eyeY - 8} C ${cx - halfW - 24} ${eyeY - 12}, ${cx - halfW - 22} ${noseTipY + 12}, ${cx - halfW + 6} ${noseTipY + 18}"
          fill="${midShadow}" stroke="#22252A" stroke-width="2"/>
    <path d="M ${cx + halfW - 4} ${eyeY - 8} C ${cx + halfW + 24} ${eyeY - 12}, ${cx + halfW + 22} ${noseTipY + 12}, ${cx + halfW - 6} ${noseTipY + 18}"
          fill="${midShadow}" stroke="#22252A" stroke-width="2"/>

    <!-- Face Base & Cross-Hatching -->
    <path d="${facePath}" fill="url(#faceGrad)" stroke="#1D2025" stroke-width="2.6"/>
    <path d="${facePath}" fill="url(#crossHatch)" opacity="0.55"/>

    <!-- Cheekbone & Temple Graphite Shading -->
    <path d="M ${cx - halfW + 14} ${cy + 12} Q ${cx - halfW + 34} ${cy + 56}, ${cx - jawW + 16} ${cy + 112}" fill="none" stroke="#525763" stroke-width="10" opacity="0.16" stroke-linecap="round"/>
    <path d="M ${cx + halfW - 14} ${cy + 12} Q ${cx + halfW - 34} ${cy + 56}, ${cx + jawW - 16} ${cy + 112}" fill="none" stroke="#525763" stroke-width="10" opacity="0.16" stroke-linecap="round"/>

    ${ageLinesSvg}
    ${facialHairSvg}
    ${renderEye(-1)}
    ${renderEye(1)}
    ${renderBrow(-1)}
    ${renderBrow(1)}
    ${noseSvg}
    ${mouthSvg}
    ${marksSvg}
    ${hairSvg}
    ${glassesSvg}

    ${showWatermark ? `
      <text x="38" y="48" fill="#475569" font-family="Consolas, monospace" font-size="11" font-weight="700">CRISYS // FORENSIC COMPOSITE SKETCH</text>
      <text x="${W - 38}" y="48" text-anchor="end" fill="#475569" font-family="Consolas, monospace" font-size="11">SEED ${seed}</text>
    ` : ''}
  </svg>`;

  const pngBuf = new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
  return sharp(pngBuf)
    .grayscale()
    .modulate({ brightness: 1.0 })
    .sharpen({ sigma: 0.7 })
    .png({ compressionLevel: 9 })
    .toBuffer();
}
