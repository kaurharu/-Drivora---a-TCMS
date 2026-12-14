import cookieParser from 'cookie-parser';
import cors from 'cors';
import 'dotenv/config';
import express from 'express';
import { query } from './db.js';
import adminRoutes from './routes/admin.js';
import authRoutes from './routes/auth.js';
import contractorRoutes from './routes/contractor.js';
import driverProfileRoutes from './routes/driver-profile.js';
import driverRoutes from './routes/drivers.js';
import meRoutes from './routes/me.js';
import shiftPlanRoutes from './routes/shift-plans.js';
import shiftRoutes from './routes/shifts.js';
import siteRoutes from './routes/sites.js';
import teamRoutes from './routes/team.js';
import timeEntryRoutes from './routes/time-entries.js';
import truckRoutes from './routes/trucks.js';

const app = express();

app.use(cors({ origin: process.env.CLIENT_ORIGIN, credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.get('/api/health', async (req, res) => {
  try {
    const result = await query('SELECT NOW() AS time');
    res.json({ status: 'ok', dbTime: result.rows[0].time });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', message: 'Database not reachable' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/contractor', contractorRoutes);
app.use('/api/sites', siteRoutes);
app.use('/api/trucks', truckRoutes);
app.use('/api/drivers', driverRoutes);
app.use('/api/shifts', shiftPlanRoutes);
app.use('/api/shifts', shiftRoutes);
app.use('/api/me/driver-profile', driverProfileRoutes);
app.use('/api/me', meRoutes);
app.use('/api/time-entries', timeEntryRoutes);
app.use('/api/team', teamRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: 'Something went wrong' });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Drivora server running on http://localhost:${PORT}`));