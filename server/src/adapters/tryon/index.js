import { FallbackTryOnProvider } from './FallbackTryOnProvider.js';
import { FashnTryOnProvider } from './FashnTryOnProvider.js';
import { GradioSpaceProvider } from './GradioSpaceProvider.js';
import { MockTryOnProvider } from './MockTryOnProvider.js';
import { FashnVtonSpaceProvider } from './spaces/FashnVtonSpaceProvider.js';
import { IdmVtonSpaceProvider } from './spaces/IdmVtonSpaceProvider.js';
import { LeffaSpaceProvider } from './spaces/LeffaSpaceProvider.js';
import { OotdSpaceProvider } from './spaces/OotdSpaceProvider.js';

export { TryOnProvider } from './TryOnProvider.js';
export {
  FallbackTryOnProvider,
  FashnTryOnProvider,
  FashnVtonSpaceProvider,
  GradioSpaceProvider,
  IdmVtonSpaceProvider,
  LeffaSpaceProvider,
  MockTryOnProvider,
  OotdSpaceProvider,
};

/** Free open-source try-on models on Hugging Face Spaces, by the names used in HF_TRYON_MODELS. */
const SPACE_MODELS = {
  'fashn-vton': (hf) => new FashnVtonSpaceProvider({ spaceUrl: hf.spaceUrl, token: hf.token, steps: hf.steps }),
  leffa: (hf) => new LeffaSpaceProvider({ token: hf.token }),
  'idm-vton': (hf) => new IdmVtonSpaceProvider({ token: hf.token }),
  ootdiffusion: (hf) => new OotdSpaceProvider({ token: hf.token }),
};
export const SPACE_MODEL_NAMES = Object.keys(SPACE_MODELS);

/** One Space provider, by name (used by `npm run tryon:check`). */
export function createSpaceProvider(name, huggingFace) {
  const factory = SPACE_MODELS[name];
  return factory ? factory(huggingFace) : null;
}

/** All configured Space models in order, wrapped so a busy one falls back to the next. */
export function createHuggingFaceProvider(huggingFace, logger = console) {
  const names = huggingFace.models.filter((name) => SPACE_MODELS[name]);
  const providers = (names.length ? names : SPACE_MODEL_NAMES).map((name) => SPACE_MODELS[name](huggingFace));
  return new FallbackTryOnProvider(providers, { logger });
}

/**
 * Chooses the try-on provider at start-up (TRYON_PROVIDER):
 *   fashn       paid FASHN AI API (needs FASHN_API_KEY)
 *   huggingface free open-source models on Hugging Face Spaces, with fallback
 *   mock        offline stand-in, for tests and demos without internet
 *   auto        fashn when a key is set, otherwise huggingface
 */
export function createTryOnProvider(config, logger = console) {
  let choice = config.tryOn.provider ?? 'auto';
  if (choice === 'auto') choice = config.fashn.apiKey ? 'fashn' : 'huggingface';

  if (choice === 'fashn') {
    if (config.fashn.apiKey) {
      return new FashnTryOnProvider({
        apiKey: config.fashn.apiKey,
        baseUrl: config.fashn.baseUrl,
        modelName: config.fashn.modelName,
        generationMode: config.fashn.generationMode,
      });
    }
    logger.warn('[tryon] TRYON_PROVIDER=fashn but FASHN_API_KEY is not set; using the free Hugging Face models.');
    choice = 'huggingface';
  }
  if (choice === 'huggingface') {
    const provider = createHuggingFaceProvider(config.huggingFace, logger);
    if (config.env !== 'test') {
      logger.log(`[tryon] free Hugging Face models, tried in order: ${provider.models.join(' -> ')}${config.huggingFace.token ? ' (with HF_TOKEN)' : ''}`);
    }
    return provider;
  }
  if (config.env !== 'test') logger.warn('[tryon] using the offline MockTryOnProvider.');
  return new MockTryOnProvider({ outcome: config.mockTryOnOutcome });
}
