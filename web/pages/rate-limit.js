// Browser demo requests operate only on the current visitor's IndexedDB database.
export const rateLimit = () => (_req, _res, next) => next()
