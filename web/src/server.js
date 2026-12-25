require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const path = require('path');

const config = require('./config');
const scanner = require('./scanner');
const mailer = require('./mailer');

const app = express();
const PORT = process.env.PORT || 4001;

app.use(cors());
app.use(express.json());

// Servir les fichiers statiques (index.html)
app.use(express.static(path.join(__dirname, '..', 'public')));

config.initializeConfig().then(() => {
  console.log('Configuration initialisee');
});

mailer.initializeMailer();

const state = {
  servers: [],
  lastScan: null,
  isScanning: false,
  knownServerIds: new Set(),
};

async function performScan() {
  if (state.isScanning) {
    console.log('Scan deja en cours, ignore');
    return;
  }

  state.isScanning = true;
  console.log("Debut d'un nouveau scan...");

  try {
    const allServers = await scanner.scanDedicatedServers();
    const filters = await config.getFilterConfig();
    const reference = await config.getReferenceConfig();

    const filteredServers = scanner.filterServers(allServers, filters);
    const enrichedServers = scanner.enrichWithDiffs(filteredServers, reference);

    const newServers = enrichedServers.filter(s => !state.knownServerIds.has(s.id));

    state.servers = enrichedServers;
    state.lastScan = new Date().toISOString();
    enrichedServers.forEach(s => state.knownServerIds.add(s.id));

    await config.saveServersCache(enrichedServers);

    if (newServers.length > 0) {
      console.log(newServers.length + ' nouvelle(s) offre(s) detectee(s)');
      await mailer.sendNewDealsNotification(newServers, reference);
    }

    console.log('Scan termine: ' + enrichedServers.length + ' serveur(s) correspondant aux criteres');
  } catch (error) {
    console.error('Erreur lors du scan:', error.message);
  } finally {
    state.isScanning = false;
  }
}

function scheduleScans() {
  const startHour = parseInt(process.env.SCAN_START_HOUR) || 9;
  const intervalHours = parseInt(process.env.SCAN_INTERVAL_HOURS) || 3;

  const cronExpression = '0 ' + startHour + '/' + intervalHours + '-18 * * *';

  cron.schedule(cronExpression, async () => {
    console.log('Scan planifie declenche');
    await performScan();
  });

  console.log('Scans planifies: ' + cronExpression);
  setTimeout(() => performScan(), 5000);
}

// === Routes API ===

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/servers', async (req, res) => {
  try {
    const cache = await config.getServersCache();
    const reference = await config.getReferenceConfig();
    res.json({
      servers: state.servers.length > 0 ? state.servers : cache.servers,
      lastScan: state.lastScan || cache.lastScan,
      total: state.servers.length || cache.servers.length,
      reference,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/scan', async (req, res) => {
  if (state.isScanning) {
    return res.status(429).json({ error: 'Scan deja en cours' });
  }

  res.json({ message: 'Scan demarre', status: 'processing' });
  performScan();
});

app.get('/api/config/reference', async (req, res) => {
  const reference = await config.getReferenceConfig();
  res.json(reference);
});

app.put('/api/config/reference', async (req, res) => {
  try {
    await config.saveReferenceConfig(req.body);
    res.json({ message: 'Configuration mise a jour', config: req.body });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/config/filters', async (req, res) => {
  const filters = await config.getFilterConfig();
  res.json(filters);
});

app.put('/api/config/filters', async (req, res) => {
  try {
    await config.saveFilterConfig(req.body);
    res.json({ message: 'Filtres mis a jour', filters: req.body });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/status', (req, res) => {
  res.json({
    isScanning: state.isScanning,
    lastScan: state.lastScan,
    serversCount: state.servers.length,
    continuousScan: true,
    emailNotifications: process.env.ENABLE_EMAIL_NOTIFICATIONS === 'true',
  });
});

// Servir index.html pour toutes les routes non-API
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log('ScanOVH serveur demarre sur le port ' + PORT);
  console.log('URL: http://localhost:' + PORT);
  scheduleScans();
});

process.on('unhandledRejection', (error) => {
  console.error('Unhandled Rejection:', error);
});
