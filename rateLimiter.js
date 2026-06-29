/**
 * Memory-efficient Rate Limiting Middleware for Express.js
 * Tracks requests by key (IP address) and sets rate limit headers.
 *
 * @param {Object} options Configuration options
 * @param {number} [options.windowMs=60000] Window duration in milliseconds
 * @param {number} [options.max=100] Maximum number of requests allowed in the window
 * @param {number} [options.statusCode=429] HTTP status code to return when rate limit exceeded
 * @param {string|Object} [options.message='Too many requests, please try again later.'] Response body when rate limited
 * @param {function} [options.keyGenerator] Function used to generate keys (defaults to client IP)
 * @param {number} [options.cleanupIntervalMs] Interval in milliseconds to run cleanup on expired entries
 * @returns {Function} Express middleware function
 */
function rateLimit(options = {}) {
  const windowMs = options.windowMs || 60 * 1000; // default 1 minute
  const max = options.max || 100;                 // default 100 requests
  const statusCode = options.statusCode || 429;
  const message = options.message || 'Too many requests, please try again later.';
  const keyGenerator = options.keyGenerator || ((req) => {
    return req.ip || 
           req.headers['x-forwarded-for'] || 
           req.connection.remoteAddress || 
           req.socket.remoteAddress;
  });

  // Keep track of IP requests memory-efficiently using a Map
  // Schema: key -> { count: number, resetTime: number }
  const store = new Map();

  // Background cleanup process to prevent memory leaks from stale/expired entries
  const cleanupIntervalMs = options.cleanupIntervalMs || Math.max(windowMs, 5 * 60 * 1000);
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, record] of store.entries()) {
      if (now >= record.resetTime) {
        store.delete(key);
      }
    }
  }, cleanupIntervalMs);

  // Unref the timer so Node can exit cleanly if this is the only active handle
  if (timer && typeof timer.unref === 'function') {
    timer.unref();
  }

  const middleware = (req, res, next) => {
    const key = keyGenerator(req);
    const now = Date.now();

    let record = store.get(key);

    // If no record exists or the current window has expired, reset/initialize the record
    if (!record || now >= record.resetTime) {
      record = {
        count: 0,
        resetTime: now + windowMs
      };
      store.set(key, record);
    }

    record.count++;

    const remaining = Math.max(0, max - record.count);
    const resetTimeSeconds = Math.ceil(record.resetTime / 1000);

    // Set standard rate limit headers
    res.setHeader('X-RateLimit-Limit', max);
    res.setHeader('X-RateLimit-Remaining', remaining);
    res.setHeader('X-RateLimit-Reset', resetTimeSeconds);

    if (record.count > max) {
      return res.status(statusCode).send(message);
    }

    next();
  };

  // Expose administrative properties for testing / manual cleanup
  middleware.store = store;
  middleware.resetKey = (key) => store.delete(key);
  middleware.cleanup = () => {
    const now = Date.now();
    for (const [key, record] of store.entries()) {
      if (now >= record.resetTime) {
        store.delete(key);
      }
    }
  };
  middleware.timer = timer;

  return middleware;
}

module.exports = rateLimit;
