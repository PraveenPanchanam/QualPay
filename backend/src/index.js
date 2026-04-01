require('dotenv').config();

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const sequelize = require('./database');
const seed = require('./seed');

// Ensure receipts directory exists
if (!fs.existsSync('/app/receipts')) fs.mkdirSync('/app/receipts', { recursive: true });

// Import routes
const employeesRouter = require('./routes/employees');
const shiftsRouter = require('./routes/shifts');
const payrollRouter = require('./routes/payroll');
const timeEntriesRouter = require('./routes/timeEntries');
const rolesRouter = require('./routes/roles');
const authRouter = require('./routes/auth');
const vendorsRouter = require('./routes/vendors');
const itemsRouter = require('./routes/items');
const purchasesRouter = require('./routes/purchases');
const analyticsRouter = require('./routes/analytics');
const receiptsRouter = require('./routes/receipts');
const settingsRouter = require('./routes/settings');
const gdriveRouter = require('./routes/gdrive');
const invoiceHistoryRouter = require('./routes/invoiceHistory');
const { startSweepScheduler } = require('./jobs/sweepScheduler');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
  next();
});

// Mount routes
app.use('/api/employees', employeesRouter);
app.use('/api/shifts', shiftsRouter);
app.use('/api/payroll', payrollRouter);
app.use('/api/time-entries', timeEntriesRouter);
app.use('/api/roles', rolesRouter);
app.use('/api/auth', authRouter);
app.use('/api/vendors', vendorsRouter);
app.use('/api/items', itemsRouter);
app.use('/api/purchases', purchasesRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/receipts', receiptsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/gdrive', gdriveRouter);
app.use('/api/invoice-history', invoiceHistoryRouter);

// Static file serving for receipt images
app.use('/receipts', express.static('/app/receipts'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
async function start() {
  try {
    // Test database connection
    await sequelize.authenticate();
    console.log('Database connection established.');

    // Sync models (auto-migration)
    await sequelize.sync({ alter: true });
    console.log('Database models synchronized.');

    // Seed data if tables are empty
    await seed();

    // Start listening
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`QualPay backend running on port ${PORT}`);

      // Start the Google Drive auto-sweep scheduler
      startSweepScheduler().catch((err) => {
        console.error('Failed to start sweep scheduler:', err.message);
      });
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

start();
