import { createTryOnProvider } from './adapters/tryon/index.js';
import { AdminController } from './controllers/AdminController.js';
import { AuthController } from './controllers/AuthController.js';
import { ProductController } from './controllers/ProductController.js';
import { TryOnController } from './controllers/TryOnController.js';
import { WishlistController } from './controllers/WishlistController.js';
import { authenticate, optionalAuthenticate } from './middleware/authenticate.js';
import { BrandRepository } from './repositories/BrandRepository.js';
import { CategoryRepository } from './repositories/CategoryRepository.js';
import { PreferenceRepository } from './repositories/PreferenceRepository.js';
import { ProductRepository } from './repositories/ProductRepository.js';
import { SizeChartRepository } from './repositories/SizeChartRepository.js';
import { TryOnRepository } from './repositories/TryOnRepository.js';
import { UserRepository } from './repositories/UserRepository.js';
import { WishlistRepository } from './repositories/WishlistRepository.js';
import { AdminService } from './services/AdminService.js';
import { AuthService } from './services/AuthService.js';
import { BrandImportService } from './services/BrandImportService.js';
import { CatalogueService } from './services/CatalogueService.js';
import { ComparisonService } from './services/ComparisonService.js';
import { ProfileService } from './services/ProfileService.js';
import { RecommendationEngine } from './services/recommendation/RecommendationEngine.js';
import { SearchService } from './services/SearchService.js';
import { PhotoStorage } from './services/storage/PhotoStorage.js';
import { TryOnService } from './services/TryOnService.js';
import { WishlistService } from './services/WishlistService.js';

/**
 * Wires the four layers together (dependency injection). Each layer only
 * receives the layer below it: controllers get services, services get
 * repositories and adapters, repositories get the database (DD-09).
 */
export async function buildContainer({ config, db, provider = null, logger = console }) {
  // 4. Data access
  const repositories = {
    userRepository: new UserRepository(db),
    brandRepository: new BrandRepository(db),
    categoryRepository: new CategoryRepository(db),
    productRepository: new ProductRepository(db),
    sizeChartRepository: new SizeChartRepository(db),
    wishlistRepository: new WishlistRepository(db),
    preferenceRepository: new PreferenceRepository(db),
    tryOnRepository: new TryOnRepository(db),
  };

  // 3. Business logic
  const photoStorage = new PhotoStorage({ uploadDir: config.uploadDir, publicDir: config.publicDir });
  await photoStorage.init();
  const tryOnProvider = provider ?? createTryOnProvider(config, logger);

  const services = {
    authService: new AuthService({ ...repositories, config }),
    searchService: new SearchService(repositories),
    catalogueService: new CatalogueService(repositories),
    comparisonService: new ComparisonService(repositories),
    wishlistService: new WishlistService(repositories),
    profileService: new ProfileService(repositories),
    recommendationEngine: new RecommendationEngine(repositories),
    tryOnService: new TryOnService({ ...repositories, provider: tryOnProvider, storage: photoStorage, config, logger }),
    brandImportService: new BrandImportService({ db, config, ...repositories }),
    adminService: new AdminService(repositories),
  };

  // 2. API
  const controllers = {
    authController: new AuthController(services),
    productController: new ProductController(services),
    wishlistController: new WishlistController(services),
    tryOnController: new TryOnController({ ...services, photoStorage }),
    adminController: new AdminController(services),
  };

  return {
    config,
    db,
    photoStorage,
    ...repositories,
    ...services,
    ...controllers,
    authenticate: authenticate(services.authService),
    optionalAuthenticate: optionalAuthenticate(services.authService),
  };
}
