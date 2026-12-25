require('dotenv').config();
const fs = require('fs').promises;
const path = require('path');

const CONFIG_DIR = path.join(__dirname, '..', 'config');
const REFERENCE_CONFIG_FILE = path.join(CONFIG_DIR, 'reference.json');
const FILTER_CONFIG_FILE = path.join(CONFIG_DIR, 'filters.json');
const SERVERS_CACHE_FILE = path.join(CONFIG_DIR, 'servers-cache.json');

// Configuration par dÃ©faut (prix TTC - TVA 20% incluse)
const defaultReference = {
  cores: parseInt(process.env.DEFAULT_REF_CORES) || 6,
  threads: parseInt(process.env.DEFAULT_REF_THREADS) || 12,
  ram: process.env.DEFAULT_REF_RAM || '32 Go',
  disk: process.env.DEFAULT_REF_DISK || '2x512 Go NVMe',
  cpu: process.env.DEFAULT_REF_CPU || 'Intel Xeon-E 2136 (3.3-4.5 GHz)',
  price: parseFloat(process.env.DEFAULT_REF_PRICE) || 42.76, // TTC
};

const defaultFilters = {
  minCores: parseInt(process.env.DEFAULT_MIN_CORES) || 8,
  maxPrice: parseFloat(process.env.DEFAULT_MAX_PRICE) || 60, // TTC
};

if (!require('fs').existsSync(CONFIG_DIR)) {
  require('fs').mkdirSync(CONFIG_DIR, { recursive: true });
}

async function initializeConfig() {
  try {
    try {
      await fs.access(REFERENCE_CONFIG_FILE);
    } catch {
      await fs.writeFile(REFERENCE_CONFIG_FILE, JSON.stringify(defaultReference, null, 2));
      console.log('Configuration de rÃ©fÃ©rence initialisÃ©e');
    }

    try {
      await fs.access(FILTER_CONFIG_FILE);
    } catch {
      await fs.writeFile(FILTER_CONFIG_FILE, JSON.stringify(defaultFilters, null, 2));
      console.log('Configuration des filtres initialisÃ©e');
    }
  } catch (error) {
    console.error('Erreur lors de l\'initialisation de la configuration:', error);
  }
}

async function getReferenceConfig() {
  try {
    const data = await fs.readFile(REFERENCE_CONFIG_FILE, 'utf8');
    return JSON.parse(data);
  } catch {
    return defaultReference;
  }
}

async function saveReferenceConfig(config) {
  await fs.writeFile(REFERENCE_CONFIG_FILE, JSON.stringify(config, null, 2));
}

async function getFilterConfig() {
  try {
    const data = await fs.readFile(FILTER_CONFIG_FILE, 'utf8');
    return JSON.parse(data);
  } catch {
    return defaultFilters;
  }
}

async function saveFilterConfig(config) {
  await fs.writeFile(FILTER_CONFIG_FILE, JSON.stringify(config, null, 2));
}

async function getServersCache() {
  try {
    const data = await fs.readFile(SERVERS_CACHE_FILE, 'utf8');
    return JSON.parse(data);
  } catch {
    return { servers: [], lastScan: null };
  }
}

async function saveServersCache(servers) {
  const cache = {
    servers,
    lastScan: new Date().toISOString(),
  };
  await fs.writeFile(SERVERS_CACHE_FILE, JSON.stringify(cache, null, 2));
  return cache;
}

module.exports = {
  initializeConfig,
  getReferenceConfig,
  saveReferenceConfig,
  getFilterConfig,
  saveFilterConfig,
  getServersCache,
  saveServersCache,
  defaultReference,
  defaultFilters,
};
