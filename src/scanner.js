const axios = require('axios');
const cheerio = require('cheerio');

const OVH_BASE_URL = process.env.OVH_BASE_URL || 'https://eco.ovhcloud.com';
const FRENCH_DATACENTERS = ['Gravelines', 'Strasbourg', 'Roubaix', 'Beauharnois', 'Warsaw'];

async function scanDedicatedServers() {
  const servers = [];

  try {
    console.log('Début du scan des serveurs dedicated OVH...');

    const listUrl = \`\${OVH_BASE_URL}/serveurs/dedies\`;
    const response = await axios.get(listUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      timeout: 30000,
    });

    const $ = cheerio.load(response.data);

    $('a[href*="/serveurs/dedies/"]').each((index, element) => {
      const href = $(element).attr('href');
      const text = $(element).text().trim();

      if (href && text && !text.includes('Tous') && !text.includes('Comparer')) {
        const serverId = href.split('/').pop();

        servers.push({
          id: serverId,
          name: text,
          url: href.startsWith('http') ? href : \`\${OVH_BASE_URL}\${href}\`,
          datacenter: extractDatacenter(text),
          status: 'unknown',
          variants: [],
        });
      }
    });

    console.log(\`\${servers.length} serveurs trouvés dans la liste\`);

    for (const server of servers) {
      try {
        const details = await scanServerDetails(server.url);
        Object.assign(server, details);
        await new Promise(resolve => setTimeout(resolve, 1000));
      } catch (error) {
        console.error(\`Erreur pour \${server.name}: \`, error.message);
      }
    }

    return servers;
  } catch (error) {
    console.error('Erreur lors du scan:', error.message);
    throw error;
  }
}

async function scanServerDetails(url) {
  const response = await axios.get(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
    timeout: 30000,
  });

  const $ = cheerio.load(response.data);
  const details = {
    cpu: '',
    cores: 0,
    threads: 0,
    variants: [],
    status: 'unavailable',
  };

  const cpuText = $('[class*="cpu"], [class*="processor"]').first().text().trim();
  if (cpuText) {
    details.cpu = cpuText;
  }

  const pageText = $('body').text();
  const coresMatch = pageText.match(/(\d+)\s*c[œo]urs?/i);
  const threadsMatch = pageText.match(/(\d+)\s*t(hreads?|hreads?)/i);
  if (coresMatch) details.cores = parseInt(coresMatch[1]);
  if (threadsMatch) details.threads = parseInt(threadsMatch[1]);

  $('[class*="config"], [class*="offer"], [class*="price"]').each((index, element) => {
    const text = $(element).text().trim();
    const priceMatch = text.match(/(\d+[.,]?\d*)\s*€/);
    const ramMatch = text.match(/(\d+)\s*Go?\s*RAM/i);
    const diskMatch = text.match(/(\d+x\d+)\s*(Go|TB)?\s*(NVMe|SSD|HDD)?/i);

    if (priceMatch) {
      details.variants.push({
        ram: ramMatch ? \`\${ramMatch[1]} Go\` : 'Non spécifié',
        disk: diskMatch ? diskMatch[0] : 'Non spécifié',
        price: parseFloat(priceMatch[1].replace(',', '.')),
        available: true,
      });
    }
  });

  const orderButton = $('a, button').filter((index, el) => {
    const text = $(el).text().toLowerCase();
    return text.includes('commander') || text.includes('order') || text.includes('callback');
  });

  orderButton.each((index, el) => {
    const text = $(el).text().toLowerCase();
    if (text.includes('rappel') || text.includes('callback')) {
      details.status = 'callback';
    } else if (text.includes('commander') || text.includes('order')) {
      details.status = 'available';
    }
  });

  const datacenterMatch = url.match(/(gravelines|strasbourg|roubaix|beauharnois|warsaw)/i);
  if (datacenterMatch) {
    details.datacenter = datacenterMatch[1];
  }

  return details;
}

function extractDatacenter(text) {
  const lower = text.toLowerCase();
  if (lower.includes('gravelines')) return 'Gravelines';
  if (lower.includes('strasbourg')) return 'Strasbourg';
  if (lower.includes('roubaix')) return 'Roubaix';
  return 'Non spécifié';
}

function filterServers(servers, filters) {
  return servers.filter(server => {
    const matchesCores = server.cores >= filters.minCores;
    const hasAvailableVariant = server.variants.some(v => 
      v.available && v.price <= filters.maxPrice
    );
    const isAvailable = server.status === 'available';
    const isFrenchDC = FRENCH_DATACENTERS.some(dc => 
      server.datacenter?.toLowerCase().includes(dc.toLowerCase())
    );

    return matchesCores && hasAvailableVariant && isAvailable && isFrenchDC;
  });
}

module.exports = {
  scanDedicatedServers,
  scanServerDetails,
  filterServers,
  FRENCH_DATACENTERS,
};
