const request = require('supertest');
const express = require('express');
const rateLimit = require('./rateLimiter');

describe('Rate Limiting Middleware', () => {
  let app;
  let limiter;

  beforeEach(() => {
    // Setup fresh middleware config for each test to isolate tests
    limiter = rateLimit({
      windowMs: 500, // 500ms window for faster tests
      max: 3,
      message: 'Too many requests'
    });

    app = express();
    app.use(limiter);
    app.get('/test', (req, res) => {
      res.status(200).send('OK');
    });
  });

  afterEach(() => {
    // Clean up the timer to prevent open handles in Jest
    if (limiter && limiter.timer) {
      clearInterval(limiter.timer);
    }
  });

  test('should allow requests within limit and set correct headers', async () => {
    const res1 = await request(app).get('/test');
    expect(res1.status).toBe(200);
    expect(res1.headers['x-ratelimit-limit']).toBe('3');
    expect(res1.headers['x-ratelimit-remaining']).toBe('2');
    expect(res1.headers['x-ratelimit-reset']).toBeDefined();

    const res2 = await request(app).get('/test');
    expect(res2.status).toBe(200);
    expect(res2.headers['x-ratelimit-remaining']).toBe('1');

    const res3 = await request(app).get('/test');
    expect(res3.status).toBe(200);
    expect(res3.headers['x-ratelimit-remaining']).toBe('0');
  });

  test('should block requests exceeding the limit with 429', async () => {
    await request(app).get('/test');
    await request(app).get('/test');
    await request(app).get('/test');

    const resBlocked = await request(app).get('/test');
    expect(resBlocked.status).toBe(429);
    expect(resBlocked.text).toBe('Too many requests');
    expect(resBlocked.headers['x-ratelimit-remaining']).toBe('0');
  });

  test('should reset request count after window expires', async () => {
    await request(app).get('/test');
    await request(app).get('/test');
    await request(app).get('/test');
    
    // 4th request gets blocked
    const resBlocked = await request(app).get('/test');
    expect(resBlocked.status).toBe(429);

    // Wait for the window to reset (500ms duration + padding)
    await new Promise(resolve => setTimeout(resolve, 550));

    // Next request should be allowed again
    const resSuccess = await request(app).get('/test');
    expect(resSuccess.status).toBe(200);
    expect(resSuccess.headers['x-ratelimit-remaining']).toBe('2');
  });

  test('should track clients by key/IP address independently', async () => {
    const customLimiter = rateLimit({
      windowMs: 500,
      max: 2,
      keyGenerator: (req) => req.headers['x-client-id'] || 'default'
    });

    const testApp = express();
    testApp.use(customLimiter);
    testApp.get('/test', (req, res) => res.sendStatus(200));

    // Request from Client A
    const resA1 = await request(testApp).get('/test').set('X-Client-Id', 'client-a');
    expect(resA1.headers['x-ratelimit-remaining']).toBe('1');

    // Request from Client B (should not affect Client A's limit)
    const resB1 = await request(testApp).get('/test').set('X-Client-Id', 'client-b');
    expect(resB1.headers['x-ratelimit-remaining']).toBe('1');

    // Second request from Client A
    const resA2 = await request(testApp).get('/test').set('X-Client-Id', 'client-a');
    expect(resA2.headers['x-ratelimit-remaining']).toBe('0');

    // Third request from Client A (blocked)
    const resA3 = await request(testApp).get('/test').set('X-Client-Id', 'client-a');
    expect(resA3.status).toBe(429);

    // Second request from Client B (allowed)
    const resB2 = await request(testApp).get('/test').set('X-Client-Id', 'client-b');
    expect(resB2.status).toBe(200);

    clearInterval(customLimiter.timer);
  });

  test('should clean up expired entries from the store to be memory efficient', async () => {
    const customLimiter = rateLimit({
      windowMs: 50,
      max: 2,
      cleanupIntervalMs: 100
    });

    const testApp = express();
    testApp.use(customLimiter);
    testApp.get('/test', (req, res) => res.sendStatus(200));

    // Send a request to populate the store
    await request(testApp).get('/test').set('X-Forwarded-For', '1.1.1.1');
    expect(customLimiter.store.size).toBe(1);

    // Wait for the window to expire and background cleanup interval to trigger
    await new Promise(resolve => setTimeout(resolve, 200));

    // The store should now be cleared of the expired entry
    expect(customLimiter.store.size).toBe(0);

    clearInterval(customLimiter.timer);
  });
});
