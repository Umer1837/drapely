import { ValidationError } from '../errors/index.js';
import {
  email,
  intList,
  oneOf,
  optionalBoolean,
  optionalNumber,
  optionalPositiveInt,
  optionalString,
  positiveInt,
  requiredNumber,
  requiredString,
  stringList,
  url,
} from './validators.js';

/** Input schemas used with validate(). Each returns the clean values. */

const GENDERS = ['men', 'women', 'unisex'];
const SORTS = ['newest', 'price_asc', 'price_desc', 'discount'];
const FEED_TYPES = ['sample', 'json', 'csv', 'shopify'];
const PRODUCT_STATUS = ['active', 'inactive'];

// ------------------------------------------------------------------ auth

export const registerSchema = ({ body = {} }) => ({
  fullName: requiredString(body.fullName, 'fullName', 'Please enter your full name.', { max: 100 }),
  email: email(body.email),
  password: requiredString(body.password, 'password', 'Please enter a password.', { max: 200 }),
});

export const loginSchema = ({ body = {} }) => ({
  email: requiredString(body.email, 'email', 'Please enter your email address.', { max: 255 }),
  password: requiredString(body.password, 'password', 'Please enter your password.', { max: 200 }),
});

// ------------------------------------------------------------- catalogue

export const idParam = ({ params }) => ({
  id: positiveInt(params.id, 'id', 'This item does not exist.'),
});

export const productQuerySchema = ({ query = {} }) => ({
  q: optionalString(query.q, 'q', { max: 100 }),
  brandIds: intList(query.brand, 'brand'),
  categoryIds: intList(query.category, 'category'),
  genders: stringList(query.gender, 'gender', { allowed: GENDERS }).map((g) => g.toLowerCase()),
  sizes: stringList(query.size, 'size'),
  minPrice: optionalNumber(query.minPrice, 'minPrice', 'Minimum price must be a positive number.'),
  maxPrice: optionalNumber(query.maxPrice, 'maxPrice', 'Maximum price must be a positive number.'),
  colours: stringList(query.colour, 'colour'),
  seasons: stringList(query.season, 'season'),
  occasions: stringList(query.occasion, 'occasion'),
  onSale: optionalBoolean(query.sale === '1' ? 'true' : query.sale, 'sale') ?? false,
  sort: query.sort ? oneOf(query.sort, 'sort', SORTS, 'Unknown sort order.') : 'newest',
  page: optionalPositiveInt(query.page, 'page', 'Page must be a positive number.') ?? 1,
});

export const compareSchema = ({ query = {} }) => ({
  // More than 4 is refused by ComparisonList with the FR-24 message; 20 stops abuse.
  ids: intList(query.ids, 'ids', { max: 20 }),
});

export const wishlistAddSchema = ({ body = {} }) => ({
  productId: positiveInt(body.productId, 'productId', 'Please choose a product.'),
});

export const productIdParam = ({ params }) => ({
  productId: positiveInt(params.productId, 'productId', 'Please choose a product.'),
});

// --------------------------------------------------------------- profile

export const profileSchema = ({ body = {} }) => {
  const result = {};
  if (body.fullName !== undefined) {
    result.fullName = requiredString(body.fullName, 'fullName', 'Please enter your full name.', { max: 100 });
  }
  if (body.preferences !== undefined) {
    if (typeof body.preferences !== 'object' || body.preferences === null || Array.isArray(body.preferences)) {
      throw new ValidationError('Preferences are not valid.', ['preferences']);
    }
    result.preferences = body.preferences; // checked in detail by UserPreference.fromInput
  }
  return result;
};

// ---------------------------------------------------------------- try-on

export const tryOnStartSchema = ({ body = {} }) => ({
  productId: positiveInt(body.productId, 'productId', 'Please choose a product to try on.'),
});

// ----------------------------------------------------------------- admin

export const brandSchema = ({ body = {} }) => ({
  name: requiredString(body.name, 'name', 'Please enter the brand name.', { max: 100 }),
  websiteUrl: url(body.websiteUrl, 'websiteUrl', 'Please enter the brand website as an http(s) link.'),
  logoUrl: url(body.logoUrl, 'logoUrl', 'The logo must be an http(s) link.', { required: false }),
  feedType: oneOf(body.feedType ?? 'json', 'feedType', FEED_TYPES, 'Feed type must be a Shopify store, JSON, CSV or sample.'),
  defaultGender:
    body.defaultGender === undefined || body.defaultGender === null || body.defaultGender === ''
      ? null
      : oneOf(body.defaultGender, 'defaultGender', GENDERS, 'Main audience must be men, women or unisex.'),
});

export const brandStatusSchema = ({ body = {} }) => {
  const isActive = optionalBoolean(body.isActive, 'isActive');
  if (isActive === null) throw new ValidationError('Choose whether the brand is active.', ['isActive']);
  return { isActive };
};

export const importSchema = ({ body = {} }) => ({
  deactivateMissing: optionalBoolean(body.deactivateMissing, 'deactivateMissing') ?? false,
});

export const adminProductQuerySchema = ({ query = {} }) => ({
  brandId: optionalPositiveInt(query.brandId, 'brandId', 'Choose a valid brand.'),
  q: optionalString(query.q, 'q', { max: 100 }),
  status: query.status ? oneOf(query.status, 'status', PRODUCT_STATUS, 'Unknown status.') : null,
  page: optionalPositiveInt(query.page, 'page', 'Page must be a positive number.') ?? 1,
});

export const productUpdateSchema = ({ body = {} }) => {
  const result = {};
  if (body.name !== undefined) result.name = requiredString(body.name, 'name', 'Please enter the product name.', { max: 200 });
  if (body.description !== undefined) result.description = optionalString(body.description, 'description', { max: 5000 }) ?? '';
  if (body.price !== undefined) result.price = requiredNumber(body.price, 'price', 'Price must be zero or more.');
  if (body.originalPrice !== undefined) {
    result.originalPrice = optionalNumber(body.originalPrice, 'originalPrice', 'Original price must be zero or more.');
  }
  if (body.currency !== undefined) {
    const currency = requiredString(body.currency, 'currency', 'Please enter a currency code.', { max: 3 });
    if (!/^[A-Za-z]{3}$/.test(currency)) throw new ValidationError('Currency must be a 3-letter code such as PKR.', ['currency']);
    result.currency = currency.toUpperCase();
  }
  if (body.categoryId !== undefined) result.categoryId = positiveInt(body.categoryId, 'categoryId', 'Please choose a category.');
  for (const field of ['colour', 'season', 'occasion']) {
    if (body[field] !== undefined) result[field] = optionalString(body[field], field, { max: 40 });
  }
  if (body.productUrl !== undefined) result.productUrl = url(body.productUrl, 'productUrl', 'The product link must be an http(s) URL.');
  if (body.isActive !== undefined) result.isActive = optionalBoolean(body.isActive, 'isActive');
  return result;
};

export const categorySchema = ({ body = {} }) => ({
  name: requiredString(body.name, 'name', 'Please enter the category name.', { max: 60 }),
  gender: oneOf(body.gender, 'gender', GENDERS, 'Choose men, women or unisex.'),
});

export const sizeChartQuerySchema = ({ query = {} }) => ({
  brandId: optionalPositiveInt(query.brandId, 'brandId', 'Choose a valid brand.'),
  categoryId: optionalPositiveInt(query.categoryId, 'categoryId', 'Choose a valid category.'),
});

export const sizeChartSchema = ({ body = {} }) => ({
  brandId: positiveInt(body.brandId, 'brandId', 'Choose a brand for the size chart.'),
  categoryId: positiveInt(body.categoryId, 'categoryId', 'Choose a category for the size chart.'),
  chartData: body.chartData, // checked by SizeChart.validate
});

export const administratorSchema = registerSchema;
