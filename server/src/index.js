
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import authRoutes from './routes/auth.js';
import clientRoutes from './routes/clients.js';
import quotationRoutes from './routes/quotations.js';
import publicRoutes from './routes/public.js';
import { handleMcp } from './mcp/server.js';
import { pool } from './db.js';

const app = express();

const allowedOrigins = [
  'https://volopay-ten.vercel.app',
  'http://localhost:5173',
  ...(process.env.CLIENT_URL || '').split(',').map(url => url.trim()).filter(Boolean)
];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Origin not allowed by CORS'));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected', service: 'QuoteFlow API' });
  } catch (error) {
    console.error('Database health check failed:', error);
    res.status(503).json({ status: 'error', database: 'disconnected' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api/public', publicRoutes);
app.all('/mcp', handleMcp);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({
    message: process.env.NODE_ENV === 'production' ? 'Something went wrong.' : 'Server error.',
    detail: process.env.NODE_ENV === 'production' ? undefined : err.message
  });
});

const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`QuoteFlow API listening on ${port}`));
