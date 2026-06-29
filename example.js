const express = require('express');
const rateLimit = require('./rateLimiter');

const app = express();
const port = process.env.PORT || 3000;

// Apply the rate limiter middleware
// For this example, we configure it to limit to 5 requests per 10 seconds
const limiter = rateLimit({
  windowMs: 10000, // 10 seconds
  max: 5,          // limit each IP to 5 requests per windowMs
  message: { error: 'Too many requests, please try again in a few seconds.' }
});

app.use(limiter);

// Sample API route
app.get('/api/data', (req, res) => {
  res.json({
    message: 'Hello, world! This is a rate-limited endpoint.',
    timestamp: new Date().toISOString()
  });
});

if (require.main === module) {
  app.listen(port, () => {
    console.log(`Rate limit example app listening on port ${port}`);
    console.log(`Try visiting: http://localhost:${port}/api/data`);
    console.log('Or test via terminal using: curl -i http://localhost:3000/api/data');
  });
}

module.exports = app;
