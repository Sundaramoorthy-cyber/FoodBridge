const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');
const { errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const publicRoutes = require('./routes/publicRoutes');
const hotelRoutes = require('./routes/hotelRoutes');
const ngoRoutes = require('./routes/ngoRoutes');
const volunteerRoutes = require('./routes/volunteerRoutes');
const scarcityRoutes = require('./routes/scarcityRoutes');
const wasteRoutes = require('./routes/wasteRoutes');
const bioreactorRoutes = require('./routes/bioreactorRoutes');
const municipalRoutes = require('./routes/municipalRoutes');
const adminRoutes = require('./routes/adminRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'", 'data:'],
      },
    },
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', apiLimiter);

// Serve static frontend and local vendor libraries (Leaflet, Chart.js)
const publicDir = path.resolve(__dirname, '../public');
const nodeModulesDir = path.resolve(__dirname, '../node_modules');

app.use(express.static(publicDir));
app.use('/uploads', express.static(env.uploadDir));
app.use('/vendor/leaflet', express.static(path.join(nodeModulesDir, 'leaflet/dist')));
app.use('/vendor/chartjs', express.static(path.join(nodeModulesDir, 'chart.js/dist')));

// API Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'foodbridge' });
});

app.use('/api/public', publicRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/hotel', hotelRoutes);
app.use('/api/ngo', ngoRoutes);
app.use('/api/volunteer', volunteerRoutes);
app.use('/api/scarcity', scarcityRoutes);
app.use('/api/waste', wasteRoutes);
app.use('/api/bioreactor', bioreactorRoutes);
app.use('/api/municipal', municipalRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/analytics', analyticsRoutes);

// 404 for unmatched API routes
app.use('/api/*', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

app.use(errorHandler);

module.exports = app;
