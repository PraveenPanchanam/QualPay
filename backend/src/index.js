require('dotenv').config();

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const sequelize = require('./database');

if (!fs.existsSync('/app/receipts')) fs.mkdirSync('/app/receipts', { recursive: true });

const authRouter = require('./routes/auth');
const employeesRouter = require('./routes/employees');
const shiftsRouter = require('./routes/shifts');
const payrollRouter = require('./routes/payroll');
const timeEntriesRouter = require('./routes/timeEntries');
const rolesRouter = require('./routes/roles');
const vendorsRouter = require('./routes/vendors');
const itemsRouter = require('./routes/items');
const purchasesRouter = require('./routes/purchases');
const analyticsRouter = require('./routes/analytics');
const receiptsRouter = require('./routes/receipts');
const settingsRouter = require('./routes/settings');
const gdriveRouter = require('./routes/gdrive');
const invoiceHistoryRouter = require('./routes/invoiceHistory');
// superAdminRouter will be created in Task 18. Commenting out for now so
// index.js stays loadable until that task lands. Task 18 uncomments.
// const superAdminRouter = require('./routes/superAdmin');

const { authMiddleware } = require('./middleware/authMiddleware');
const { tenantScopeMiddleware } = require('./middleware/tenantScopeMiddleware');
const { startSweepScheduler } = require('./jobs/sweepScheduler');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
  next();
});

// Public
app.get('/api/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));
app.use('/api/auth', authRouter);

// Super Admin back-office (auth required; super-admin gate inside router)
// Enabled in Task 18.
// app.use('/api/admin', authMiddleware, superAdminRouter);

// All other /api/* routes: auth + tenant scope
app.use('/api', authMiddleware, tenantScopeMiddleware);

app.use('/api/employees', employeesRouter);
app.use('/api/shifts', shiftsRouter);
app.use('/api/payroll', payrollRouter);
app.use('/api/time-entries', timeEntriesRouter);
app.use('/api/roles', rolesRouter);
app.use('/api/vendors', vendorsRouter);
app.use('/api/items', itemsRouter);
app.use('/api/purchases', purchasesRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/receipts', receiptsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/gdrive', gdriveRouter);
app.use('/api/invoice-history', invoiceHistoryRouter);

app.use('/receipts', express.static('/app/receipts'));

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

async function start() {
  try {
    await sequelize.authenticate();
    console.log('Database connection established.');
    await sequelize.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
    await sequelize.query(`CREATE EXTENSION IF NOT EXISTS citext`);
    const { User, Tenant, TenantMembership } = require('./models');
    // Sync only public-schema models. Tenant-scoped models live in per-tenant
    // schemas and are created by tenantSchema.createTenantSchema() during
    // tenant provisioning; NEVER sync them against the default search_path.
    await User.sync();
    await Tenant.sync();
    await TenantMembership.sync();

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`QualPay backend running on port ${PORT}`);
      startSweepScheduler().catch((err) => console.error('Failed to start sweep scheduler:', err.message));
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

start();
