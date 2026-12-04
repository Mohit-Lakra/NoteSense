require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

async function main() {
  for (const key of ['JWT_SECRET', 'INTERNAL_API_KEY', 'AI_SERVICE_URL', 'MONGO_URI']) {
    if (!process.env[key]) throw new Error('Missing configuration: ' + key);
  }
  const app = express();
  const origins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5173').split(',').map(s => s.trim());
  app.use(cors({ origin: (origin, done) => done(null, !origin || origins.includes(origin)) }));
  app.use(express.json({limit: '1mb'}));
  app.use('/api/auth', rateLimit({windowMs: 900000, limit: 100}));
  app.get('/api/health', (_req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ready});
  });
  for (const route of ['auth', 'notes', 'doubts', 'flashcards']) {
    app.use('/api/' + route, require('./routes/' + route));
  }
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 :
      err.name === 'CastError' || err.name === 'ValidationError' ? 400 : err.status || 500;
    res.status(status).json({error: status >= 500 ? 'Service unavailable. Please retry.' :
      status === 413 ? 'Maximum file size is 5 MiB.' : err.message});
  });
  await mongoose.connect(process.env.MONGO_URI, {serverSelectionTimeoutMS: 8000});
  await require("./services/worker")();
  app.listen(process.env.PORT || 5000);
}
main().catch(err => {
  console.error('Startup failed:', err.name, err.message.startsWith('Missing configuration') ? err.message : 'Check database connectivity.');
  process.exitCode = 1;
});
