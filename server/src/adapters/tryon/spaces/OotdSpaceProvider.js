import { GradioSpaceProvider } from '../GradioSpaceProvider.js';

const CATEGORIES = { tops: 'Upper-body', bottoms: 'Lower-body', 'one-pieces': 'Dress' };

/**
 * OOTDiffusion (AAAI 2025), https://huggingface.co/spaces/levihsu/OOTDiffusion
 * The full-body ("DC") endpoint handles tops, bottoms and dresses.
 */
export class OotdSpaceProvider extends GradioSpaceProvider {
  static DEFAULT_URL = 'https://levihsu-ootdiffusion.hf.space';

  constructor({ spaceUrl = OotdSpaceProvider.DEFAULT_URL, ...rest } = {}) {
    super({ spaceUrl, ...rest });
  }

  get name() {
    return 'ootdiffusion';
  }

  get apiName() {
    return 'process_dc';
  }

  // person, garment, category, number of images, steps, guidance scale, seed
  buildInputs(person, garment, { category = 'tops' } = {}) {
    return [person, garment, CATEGORIES[category] ?? 'Upper-body', 1, 20, 2, 42];
  }
}
