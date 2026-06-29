# Rate Limiter Middleware

A memory-efficient, configurable Rate Limiting Middleware for Express.js that tracks requests by IP address (or custom keys), returns standard rate limit headers, and automatically purges expired records to prevent memory leaks.

## Features

- **Configurable limits:** Define maximum requests (`max`) and window duration (`windowMs`).
- **Standard headers:** Sets `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset` (in Unix timestamp seconds).
- **Memory-efficient:** Automatically clean up expired clients from memory using a background interval timer.
- **Customizable keys:** Supply a custom key generator function (e.g., to track users by API keys or custom identifiers).
- **Test coverage:** Complete test suite verifying limits, header values, IP tracking isolation, and memory cleanup.

## Installation

```bash
npm install
```

## Usage

```javascript
const express = require('express');
const rateLimit = require('./rateLimiter');

const app = express();

// Apply rate limiter: max 100 requests per minute
app.use(rateLimit({
  windowMs: 60000, // 1 minute
  max: 100,        // limit each IP to 100 requests per windowMs
  message: 'Too many requests, please try again later.' // optional custom response message
}));

app.get('/api', (req, res) => {
  res.json({ data: 'Hello World' });
});

app.listen(3000);
```

## Options

| Option | Type | Default | Description |
|---|---|---|---|
| `windowMs` | `number` | `60000` | Duration of the rate limiting window in milliseconds. |
| `max` | `number` | `100` | Maximum number of requests allowed during a single window. |
| `statusCode` | `number` | `429` | HTTP response code returned when rate limit is exceeded. |
| `message` | `string \| Object` | `'Too many requests...'` | Response body returned when rate limited. |
| `keyGenerator` | `function` | `req => req.ip \| ...` | Custom function to identify clients (defaults to remote IP). |
| `cleanupIntervalMs` | `number` | `max(windowMs, 5min)`| Interval at which expired entries are removed from memory. |

## Development and Testing

Run tests with Jest:
```bash
npm test
```

Run the example app:
```bash
npm start
```
