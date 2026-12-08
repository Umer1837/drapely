import { GradioSpaceProvider } from '../GradioSpaceProvider.js';

/**
 * FASHN VTON 1.5 (Apache-2.0), https://huggingface.co/spaces/fashn-ai/fashn-vton-1.5
 * Handles tops, bottoms and one-piece outfits, and garments photographed on a model.
 */
export class FashnVtonSpaceProvider extends GradioSpaceProvider {
  static DEFAULT_URL = 'https://fashn-ai-fashn-vton-1-5.hf.space';
  #steps;

  constructor({ spaceUrl = FashnVtonSpaceProvider.DEFAULT_URL, steps = 30, ...rest } = {}) {
    super({ spaceUrl, ...rest });
    this.#steps = steps;
  }

  get name() {
    return 'fashn-vton';
  }

  get apiName() {
    return 'try_on';
  }

  // person, garment, category, photo type, sampling steps, guidance scale, seed, segmentation free
  buildInputs(person, garment, { category = 'tops', photoType = 'model' } = {}) {
    return [person, garment, category, photoType, this.#steps, 1.5, 42, true];
  }
}
