/**
 * `npm run tryon:check -w server`            one real try-on through the configured
 *                                            free models, with automatic fallback
 * `npm run tryon:check -w server -- leffa`   test one model only
 *   (models: fashn-vton, leffa, idm-vton, ootdiffusion)
 *
 * Uses the FASHN Space's public example person photo and example garment
 * (or a garment image URL given as a second argument). Prints which model
 * answered and how long it took, and saves the result to
 * server/.data/tryon-check.<ext>. Each run uses a little of today's free GPU time.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { SPACE_MODEL_NAMES, createHuggingFaceProvider, createSpaceProvider } from '../src/adapters/tryon/index.js';
import { FashnVtonSpaceProvider } from '../src/adapters/tryon/spaces/FashnVtonSpaceProvider.js';
import { SERVER_ROOT, loadConfig } from '../src/config.js';

const config = loadConfig();
const hf = config.huggingFace;
const [modelArg, garmentArg] = process.argv.slice(2);
const quiet = { log() {}, warn: (message) => console.log(`  ${message}`) };

let provider;
if (modelArg && modelArg !== 'all') {
  provider = createSpaceProvider(modelArg, hf);
  if (!provider) {
    console.error(`Unknown model "${modelArg}". Use one of: ${SPACE_MODEL_NAMES.join(', ')}`);
    process.exit(1);
  }
} else {
  provider = createHuggingFaceProvider(hf, quiet);
}
console.log(`Testing: ${provider.models ? provider.models.join(' -> ') : provider.name}${hf.token ? ' (with HF_TOKEN)' : ' (no HF_TOKEN: anonymous free GPU time)'}`);

/** Downloads an image and returns it as a data URI (so a slow Space is not hit again later). */
async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const type = (response.headers.get('content-type') ?? 'image/png').split(';')[0];
  return `data:${type};base64,${Buffer.from(await response.arrayBuffer()).toString('base64')}`;
}

/** Example person and garment photos published by the Spaces for demos. */
async function exampleImages() {
  const sources = [
    async () => {
      const c = await (await fetch(`${FashnVtonSpaceProvider.DEFAULT_URL}/config`, { signal: AbortSignal.timeout(30_000) })).json();
      const [person, garment, category] = c.components.find((x) => x.type === 'dataset' && /Complete/i.test(x.props?.label ?? '')).props.samples[0];
      return { person: person.url, garment: garment.url, category };
    },
    async () => {
      const base = 'https://franciszzj-leffa.hf.space';
      const c = await (await fetch(`${base}/config`, { signal: AbortSignal.timeout(30_000) })).json();
      const [people, garments] = c.components.filter((x) => x.type === 'dataset');
      const url = (sample) => sample[0].url ?? `${base}${c.api_prefix ?? ''}/file=${sample[0].path}`;
      return { person: url(people.props.samples[0]), garment: url(garments.props.samples[0]), category: 'tops' };
    },
  ];
  for (const source of sources) {
    try {
      const { person, garment, category } = await source();
      return { person: await download(person), garment: await download(garment), category };
    } catch (error) {
      console.log(`  (example images not available from one Space: ${error.message})`);
    }
  }
  throw new Error('could not download any example photos');
}

try {
  const examples = await exampleImages();
  const garment = garmentArg ?? examples.garment;
  const category = garmentArg ? 'tops' : examples.category ?? 'tops';
  const person = { url: examples.person };

  const started = Date.now();
  const jobId = await provider.submit(person.url, garment, { category, photoType: 'model', description: 'a garment' });
  console.log(`Submitted (${category}); waiting for the result...`);

  let result;
  for (;;) {
    result = await provider.getStatus(jobId);
    if (result.status === 'completed' || result.status === 'failed') break;
    if (Date.now() - started > 300_000) {
      result = { status: 'failed', error: 'no result after 5 minutes' };
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }

  const seconds = ((Date.now() - started) / 1000).toFixed(0);
  if (result.status !== 'completed') {
    console.error(`FAILED after ${seconds}s: ${result.error}`);
    process.exitCode = 1;
  } else {
    const [, type, data] = /^data:image\/([a-z+]+);base64,(.*)$/s.exec(result.resultUrl) ?? [];
    const file = path.join(SERVER_ROOT, '.data', `tryon-check.${(type ?? 'png').replace('+xml', '')}`);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, Buffer.from(data ?? '', 'base64'));
    console.log(`OK in ${seconds}s from ${result.model ?? provider.name}. Result saved to ${file}`);
    if (Number(seconds) > config.tryOn.timeoutMs / 1000) {
      console.log('Note: that is longer than TRYON_TIMEOUT_SECONDS; raise it in server/.env.');
    }
  }
} catch (error) {
  console.error(`FAILED: ${error.service ?? error.message}`);
  process.exitCode = 1;
}
