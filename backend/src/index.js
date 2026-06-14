import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { seed } from './utils/seed.js';
import authRoutes from './routes/auth.js';
import conversationRoutes from './routes/conversations.js';
import chatRoutes from './routes/chat.js';
import adminRoutes from './routes/admin.js';

const app = express();
const PORT = process.env.PORT || 5102;

app.use(cors());
app.use(express.json());

// Run seed
seed();

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/admin', adminRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(`[server] 枫雨在线后端已启动: http://localhost:${PORT}`);
});
