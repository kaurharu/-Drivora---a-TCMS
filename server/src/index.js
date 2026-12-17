import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import 'dotenv/config';
import { query } from './db.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import contractorRoutes from './routes/contractor.js';
import siteRoutes from './routes/sites.js';
import truckRoutes from './routes/trucks.js';
import driverRoutes from './routes/drivers.js';
import shiftPlanRoutes from './routes/shift-plans.js';
import shiftRoutes from './routes/shifts.js';
import photoRoutes, { photoViewRoutes } from './routes/photo.js';
import meRoutes from './routes/me.js';
import driverProfileRoutes from './routes/driver-profile.js';
import timeEntryRoutes from './routes/time-entries.js';
import teamRoutes from './routes/team.js';
import leaveRoutes from './routes/leave.js';
import invoiceRoutes from './routes/invoices.js';
import runSheetRoutes from './routes/run-sheets.js';
import fuelRoutes from './routes/fuel.js';
import noticeRoutes from './routes/notices.js';
import chatRoutes from './routes/chat.js';

const app = express();

app.use(cors({ origin: process.env.CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: '400kb' })); // room for a small profile photo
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
app.use('/api/photos', photoViewRoutes);                 // open a team member's photo
app.use('/api/me/photo', photoRoutes);                 // before /api/me: any role can have a photo
app.use('/api/me/driver-profile', driverProfileRoutes);
app.use('/api/me', meRoutes);
app.use('/api/time-entries', timeEntryRoutes);
app.use('/api/team', teamRoutes);
app.use('/api/leave', leaveRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/run-sheets', runSheetRoutes);
app.use('/api/fuel', fuelRoutes);
app.use('/api/notices', noticeRoutes);
app.use('/api/chat', chatRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  // A body that's too big gets a clear message instead of "Something went wrong"
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'That file is too large' });
  if (err.publicMessage) return res.status(err.status ?? 500).json({ message: err.publicMessage });
  res.status(500).json({ message: 'Something went wrong' });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Drivora server running on http://localhost:${PORT}`));
