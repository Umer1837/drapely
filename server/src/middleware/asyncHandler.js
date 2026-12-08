/**
 * Wraps an async controller so a thrown or rejected error reaches Express's
 * next(error) instead of crashing the process (SDS 8.4 step 3).
 */
export function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}
