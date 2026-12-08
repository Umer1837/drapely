import { GradioSpaceProvider } from '../GradioSpaceProvider.js';

/**
 * IDM-VTON (ECCV 2024), https://huggingface.co/spaces/yisol/IDM-VTON
 * Trained on upper-body garments only, so it is skipped for bottoms and outfits.
 */
export class IdmVtonSpaceProvider extends GradioSpaceProvider {
  static DEFAULT_URL = 'https://yisol-idm-vton.hf.space';

  constructor({ spaceUrl = IdmVtonSpaceProvider.DEFAULT_URL, ...rest } = {}) {
    super({ spaceUrl, ...rest });
  }

  get name() {
    return 'idm-vton';
  }

  get apiName() {
    return 'tryon';
  }

  supports({ category = 'tops' } = {}) {
    return category === 'tops';
  }

  // person (image editor value), garment, garment description, auto-mask, auto-crop, steps, seed
  buildInputs(person, garment, { description = 'a garment' } = {}) {
    return [{ background: person, layers: [], composite: null }, garment, description, true, true, 30, 42];
  }
}
