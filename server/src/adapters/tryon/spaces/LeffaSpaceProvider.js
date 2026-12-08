import { GradioSpaceProvider } from '../GradioSpaceProvider.js';

const GARMENT_TYPES = { tops: 'upper_body', bottoms: 'lower_body', 'one-pieces': 'dresses' };

/**
 * Leffa (CVPR 2025), https://huggingface.co/spaces/franciszzj/Leffa
 * The VITON-HD model is best for tops; the DressCode model also does bottoms and dresses.
 */
export class LeffaSpaceProvider extends GradioSpaceProvider {
  static DEFAULT_URL = 'https://franciszzj-leffa.hf.space';

  constructor({ spaceUrl = LeffaSpaceProvider.DEFAULT_URL, ...rest } = {}) {
    super({ spaceUrl, ...rest });
  }

  get name() {
    return 'leffa';
  }

  get apiName() {
    return 'leffa_predict_vt';
  }

  // person, garment, accelerate, steps, guidance, seed, model type, garment type, repaint
  buildInputs(person, garment, { category = 'tops' } = {}) {
    const garmentType = GARMENT_TYPES[category] ?? 'upper_body';
    const model = garmentType === 'upper_body' ? 'viton_hd' : 'dress_code';
    return [person, garment, false, 30, 2.5, 42, model, garmentType, false];
  }
}
