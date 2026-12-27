window.Grafos = window.Grafos || {};

(function () {
  const SETTINGS_KEY = 'grafos_crypto_settings_v1';
  const ERC20_TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

  const DEFILLAMA_CHAIN = {
    eth: 'ethereum',
    bsc: 'bsc',
    polygon: 'polygon',
    arbitrum: 'arbitrum',
    base: 'base',
    optimism: 'optimism'
  };

  const COINGECKO_NATIVE = {
    eth: 'coingecko:ethereum',
    bsc: 'coingecko:binancecoin',
    polygon: 'coingecko:matic-network',
    arbitrum: 'coingecko:ethereum',
    base: 'coingecko:ethereum',
    optimism: 'coingecko:ethereum',
    btc: 'coingecko:bitcoin'
  };

  const STABLE_SYMBOLS = new Set(['USDT', 'USDC', 'BUSD', 'DAI', 'FDUSD', 'TUSD', 'USDD', 'PYUSD', 'FRAX', 'USD1']);

  const KNOWN_SELECTORS = {
    '0xa9059cbb': 'transfer',
    '0x095ea7b3': 'approve',
    '0x23b872dd': 'transferFrom',
    '0x38ed1739': 'swapExactTokensForTokens',
    '0x7ff36ab5': 'swapExactETHForTokens',
    '0x18cbafe5': 'swapExactTokensForETH',
    '0x5c11d795': 'swapExactTokensForTokensFee',
    '0xfb3bdb41': 'swapETHForExactTokens',
    '0xd0e30db0': 'deposit (Wrap)',
    '0x2e1a7d4d': 'withdraw (Unwrap)',
    '0x3593564c': 'execute (UniversalRouter)',
    '0x5ae401dc': 'multicall',
    '0xac9650d8': 'multicall',
    '0x04e45aaf': 'exactInputSingle (Swap)',
    '0x12aa3caf': 'swap (1inch)',
    '0xe449022e': 'uniswapV3Swap (1inch)',
    '0x414bf389': 'exactInputSingle',
    '0xb858183f': 'exactInput',
    '0xc04b8d59': 'exactInput (V3)',
    '0x617ba037': 'supply (Aave)',
    '0x69328dec': 'withdraw (Aave)'
  };

  // Curated public known entities (Exchanges, DEXs, Bridges, Mixers, System)
  const KNOWN_ENTITIES = {
    '0x8894e0a0c962cb723c1976a4421c95949be2d4e3': { name: 'Binance: Hot Wallet 6', category: 'exchange' },
    '0xf977814e90da44bfa03b6295a0616a897441acec': { name: 'Binance: Hot Wallet 20', category: 'exchange' },
    '0x28c6c06298d514db089934071355e5743bf21d60': { name: 'Binance: Hot Wallet 14', category: 'exchange' },
    '0x21a31ee1afc51d94c2efccaa2092ad1028285549': { name: 'Binance: Hot Wallet 15', category: 'exchange' },
    '0xdfd5293d8e347dfe59e90efd55b2956a1343963d': { name: 'Binance: Hot Wallet 16', category: 'exchange' },
    '0xeb2d2f1b8c558a40207669291fda468e50c8a0bb': { name: 'Binance: Hot Wallet 11', category: 'exchange' },
    '0x5a52e96bacdabb82fd05763e25335261b270efcb': { name: 'Binance: Hot Wallet 28', category: 'exchange' },
    '0xe2fc31f812a9b9b6489f042506f08c74bae45263': { name: 'Binance: Hot Wallet 7', category: 'exchange' },
    '0xa180fe01b906a1be37be6c534a3300785b20d947': { name: 'Binance: Hot Wallet 12', category: 'exchange' },
    '0x71660c4005ba85c37ccec55d0c4493e66fe775d3': { name: 'Coinbase: Hot Wallet 1', category: 'exchange' },
    '0xa9d1e08c7793af67e9d92fe308d5697fb81d3e43': { name: 'Coinbase: Hot Wallet 10', category: 'exchange' },
    '0x6cc5f688a315f3dc28a7781717a9a798a59fda7b': { name: 'OKX: Hot Wallet', category: 'exchange' },
    '0x5041ed759dd4afc3a72b8192c143f72f4724081a': { name: 'OKX: Hot Wallet 2', category: 'exchange' },
    '0xf89d7b9c864f589bbf53a82105107622b35eaa40': { name: 'Bybit: Hot Wallet', category: 'exchange' },
    '0x2910543af39aba0cd09dbb2d50200b3e800a63d2': { name: 'Kraken: Hot Wallet', category: 'exchange' },
    '0xd6216fc19db775df9774a6e33526131da7d19a2c': { name: 'KuCoin: Hot Wallet', category: 'exchange' },
    '0xeb2629a2734e272bcc07bda959863f316f4bd4cf': { name: 'KuCoin: Hot Wallet 2', category: 'exchange' },
    '0x75e89d5979e4f6fba9f97c104c2f0afb3f1dcb88': { name: 'MEXC: Hot Wallet', category: 'exchange' },
    '0x0d0707963952f2fba59dd06f2b425ace40b492fe': { name: 'Gate.io: Hot Wallet', category: 'exchange' },
    '0x10ed43c718714eb63d5aa57b78b54704e256024e': { name: 'PancakeSwap: Router v2', category: 'dex' },
    '0x13f4ea83d0bd40e75c8222255bc855a974568dd4': { name: 'PancakeSwap: SmartRouter v3', category: 'dex' },
    '0x1b81d678ffb9c0263b24a97847620c99d213eb14': { name: 'PancakeSwap: V3 Position/Router', category: 'dex' },
    '0x7a250d5630b4cf539739df2c5dacb4c659f2488d': { name: 'Uniswap: Router v2', category: 'dex' },
    '0xe592427a0aece92de3edee1f18e0157c05861564': { name: 'Uniswap: SwapRouter v3', category: 'dex' },
    '0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45': { name: 'Uniswap: SwapRouter02', category: 'dex' },
    '0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad': { name: 'Uniswap: Universal Router', category: 'dex' },
    '0x1111111254fb6c44bac0bed2854e76f90643097d': { name: '1inch: Aggregation Router v4', category: 'dex' },
    '0x1111111254eeb25477b68fb85ed929f73a960582': { name: '1inch: Aggregation Router v5', category: 'dex' },
    '0x4a364f8c717caad9a442737eb7b8a55cc6cf18d8': { name: 'Stargate: Router (Bridge)', category: 'bridge' },
    '0x0000000000000000000000000000000000001004': { name: 'BNB Chain: Token Hub Bridge', category: 'bridge' },
    '0x722122df12d4e14e13ac3b6895a86e84145b6967': { name: 'Tornado Cash: Proxy', category: 'mixer' },
    '0xd90e2f925da726b50c4ed8d0fb90ad053324f31b': { name: 'Tornado Cash: Router', category: 'mixer' },
    '0x000000000000000000000000000000000000dead': { name: 'Burn Address (0xdead)', category: 'burn' },
    '0x0000000000000000000000000000000000000000': { name: 'Zero / Mint / Burn', category: 'burn' }
  };

  // Top well-known tokens per chain for keyless RPC balanceOf Token Holdings scanning
  const POPULAR_TOKENS = {
    bsc: [
      { address: '0x55d398326f99059ff775485246999027b3197955', symbol: 'USDT', name: 'Tether USD (BSC)', decimals: 18 },
      { address: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d', symbol: 'USDC', name: 'USD Coin (BSC)', decimals: 18 },
      { address: '0xe9e7cea3dedca5984780bafc599bd69add087d56', symbol: 'BUSD', name: 'BUSD Token', decimals: 18 },
      { address: '0xc5f0f7b66764f6ec8c8dff7ba683102295e16409', symbol: 'FDUSD', name: 'First Digital USD', decimals: 18 },
      { address: '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c', symbol: 'WBNB', name: 'Wrapped BNB', decimals: 18 },
      { address: '0x2170ed0880ac9a755fd29b2688956bd959f933f8', symbol: 'ETH', name: 'Binance-Peg Ethereum', decimals: 18 },
      { address: '0x7130d2a12b9bcbfae4f2634d864a1ee1ce3ead9c', symbol: 'BTCB', name: 'Binance-Peg BTCB', decimals: 18 },
      { address: '0x1af3f329e8be154074d8769d1ffa4ee058b1dbc3', symbol: 'DAI', name: 'Dai Token (BSC)', decimals: 18 },
      { address: '0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82', symbol: 'CAKE', name: 'PancakeSwap Token', decimals: 18 },
      { address: '0xba2ae424d960c26247dd6c32edc70b295c744c43', symbol: 'DOGE', name: 'Binance-Peg Dogecoin', decimals: 8 },
      { address: '0x1d2f0da169ceb9fc7b3144628db156f3f6c60dbe', symbol: 'XRP', name: 'Binance-Peg XRP', decimals: 18 }
    ],
    eth: [
      { address: '0xdac17f958d2ee523a2206206994597c13d831ec7', symbol: 'USDT', name: 'Tether USD', decimals: 6 },
      { address: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', symbol: 'USDC', name: 'USD Coin', decimals: 6 },
      { address: '0x6b175474e89094c44da98b954eedeac495271d0f', symbol: 'DAI', name: 'Dai Stablecoin', decimals: 18 },
      { address: '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', symbol: 'WETH', name: 'Wrapped Ether', decimals: 18 },
      { address: '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599', symbol: 'WBTC', name: 'Wrapped BTC', decimals: 8 },
      { address: '0x514910771af9ca656af840dff83e8264ecf986ca', symbol: 'LINK', name: 'ChainLink Token', decimals: 18 },
      { address: '0x1f9840a85d5af5bf1d1762f925bdaddc4201f984', symbol: 'UNI', name: 'Uniswap', decimals: 18 },
      { address: '0x95ad61b0a150d79219dcf64e1e6cc01f0b64c4ce', symbol: 'SHIB', name: 'SHIBA INU', decimals: 18 }
    ],
    polygon: [
      { address: '0xc2132d05d31c914a87c6611c10748aeb04b58e8f', symbol: 'USDT', name: 'Tether USD (PoS)', decimals: 6 },
      { address: '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359', symbol: 'USDC', name: 'USD Coin', decimals: 6 },
      { address: '0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270', symbol: 'WPOL', name: 'Wrapped POL', decimals: 18 },
      { address: '0x7ceb23fd6bc0add59e62ac25578270cff1b9f619', symbol: 'WETH', name: 'Wrapped Ether', decimals: 18 }
    ],
    arbitrum: [
      { address: '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9', symbol: 'USDT', name: 'Tether USD', decimals: 6 },
      { address: '0xaf88d065e77c8cc2239327c5edb3a432268e5831', symbol: 'USDC', name: 'USD Coin', decimals: 6 },
      { address: '0x82af49447d8a07e3bd95bd0d56f35241523fbab1', symbol: 'WETH', name: 'Wrapped Ether', decimals: 18 }
    ],
    base: [
      { address: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', symbol: 'USDC', name: 'USD Coin', decimals: 6 },
      { address: '0x4200000000000000000000000000000000000006', symbol: 'WETH', name: 'Wrapped Ether', decimals: 18 }
    ],
    optimism: [
      { address: '0x94b008aa00579c1307b0ef2c499ad98a8ce58e58', symbol: 'USDT', name: 'Tether USD', decimals: 6 },
      { address: '0x0b2c639c533813f4aa9d7837caf62653d097ff85', symbol: 'USDC', name: 'USD Coin', decimals: 6 },
      { address: '0x4200000000000000000000000000000000000006', symbol: 'WETH', name: 'Wrapped Ether', decimals: 18 }
    ]
  };

  const priceCache = new Map(); // key -> { price, ts }

  const CHAINS = {
    eth: {
      id: 'eth',
      chainId: 1,
      name: 'Ethereum',
      shortName: 'ETH',
      symbol: 'ETH',
      decimals: 18,
      family: 'evm',
      explorer: 'https://etherscan.io',
      blockscoutHost: 'eth.blockscout.com',
      routescanSupported: true,
      moralisChain: 'eth',
      noderealHost: 'eth-mainnet.nodereal.io',
      alchemyHost: 'eth-mainnet.g.alchemy.com',
      rpcUrls: ['https://ethereum-rpc.publicnode.com', 'https://1rpc.io/eth'],
      color: '#818cf8'
    },
    bsc: {
      id: 'bsc',
      chainId: 56,
      name: 'BNB Smart Chain',
      shortName: 'BSC',
      symbol: 'BNB',
      decimals: 18,
      family: 'evm',
      explorer: 'https://bscscan.com',
      blockscoutHost: null,
      routescanSupported: false,
      moralisChain: 'bsc',
      noderealHost: 'bsc-mainnet.nodereal.io',
      alchemyHost: 'bnb-mainnet.g.alchemy.com',
      rpcUrls: ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.binance.org', 'https://1rpc.io/bnb'],
      color: '#eab308'
    },
    polygon: {
      id: 'polygon',
      chainId: 137,
      name: 'Polygon PoS',
      shortName: 'POL',
      symbol: 'POL',
      decimals: 18,
      family: 'evm',
      explorer: 'https://polygonscan.com',
      blockscoutHost: 'polygon.blockscout.com',
      routescanSupported: true,
      moralisChain: 'polygon',
      noderealHost: null,
      alchemyHost: 'polygon-mainnet.g.alchemy.com',
      rpcUrls: ['https://1rpc.io/matic'],
      color: '#a855f7'
    },
    arbitrum: {
      id: 'arbitrum',
      chainId: 42161,
      name: 'Arbitrum One',
      shortName: 'ARB',
      symbol: 'ETH',
      decimals: 18,
      family: 'evm',
      explorer: 'https://arbiscan.io',
      blockscoutHost: 'arbitrum.blockscout.com',
      routescanSupported: true,
      moralisChain: 'arbitrum',
      noderealHost: null,
      alchemyHost: 'arb-mainnet.g.alchemy.com',
      rpcUrls: ['https://1rpc.io/arb'],
      color: '#38bdf8'
    },
    base: {
      id: 'base',
      chainId: 8453,
      name: 'Base',
      shortName: 'BASE',
      symbol: 'ETH',
      decimals: 18,
      family: 'evm',
      explorer: 'https://basescan.org',
      blockscoutHost: 'base.blockscout.com',
      routescanSupported: true,
      moralisChain: 'base',
      noderealHost: null,
      alchemyHost: 'base-mainnet.g.alchemy.com',
      rpcUrls: ['https://1rpc.io/base'],
      color: '#2563eb'
    },
    optimism: {
      id: 'optimism',
      chainId: 10,
      name: 'Optimism',
      shortName: 'OP',
      symbol: 'ETH',
      decimals: 18,
      family: 'evm',
      explorer: 'https://optimistic.etherscan.io',
      blockscoutHost: 'optimism.blockscout.com',
      routescanSupported: true,
      moralisChain: 'optimism',
      noderealHost: null,
      alchemyHost: 'opt-mainnet.g.alchemy.com',
      rpcUrls: ['https://1rpc.io/op'],
      color: '#ef4444'
    },
    btc: {
      id: 'btc',
      chainId: null,
      name: 'Bitcoin',
      shortName: 'BTC',
      symbol: 'BTC',
      decimals: 8,
      family: 'btc',
      explorer: 'https://mempool.space',
      color: '#f59e0b'
    }
  };

  let proxyAvailableCache = null;

  function loadSettings() {
    if (window.Grafos.Net) return window.Grafos.Net.loadSettings();
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          onlineMode: Boolean(parsed.onlineMode),
          etherscanKey: String(parsed.etherscanKey || '').trim(),
          bscscanKey: String(parsed.bscscanKey || '').trim(),
          moralisKey: String(parsed.moralisKey || '').trim(),
          noderealKey: String(parsed.noderealKey || '').trim(),
          alchemyKey: String(parsed.alchemyKey || '').trim(),
          preferredProvider: String(parsed.preferredProvider || 'auto')
        };
      }
    } catch { /* ignore */ }
    return {
      onlineMode: false,
      etherscanKey: '',
      bscscanKey: '',
      moralisKey: '',
      noderealKey: '',
      alchemyKey: '',
      preferredProvider: 'auto'
    };
  }

  function saveSettings(next) {
    if (window.Grafos.Net) return window.Grafos.Net.saveSettings(next);
    const clean = {
      onlineMode: Boolean(next.onlineMode),
      etherscanKey: String(next.etherscanKey || '').trim(),
      bscscanKey: String(next.bscscanKey || '').trim(),
      moralisKey: String(next.moralisKey || '').trim(),
      noderealKey: String(next.noderealKey || '').trim(),
      alchemyKey: String(next.alchemyKey || '').trim(),
      preferredProvider: String(next.preferredProvider || 'auto')
    };
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(clean));
    } catch { /* ignore */ }
    return clean;
  }

  async function detectProxy(force = false) {
    if (window.Grafos.Net) return window.Grafos.Net.detectProxy(force);
    if (!force && proxyAvailableCache !== null) return proxyAvailableCache;
    if (!window.location.protocol.startsWith('http')) {
      proxyAvailableCache = false;
      return false;
    }
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1200);
      const res = await fetch('/api/health', { cache: 'no-store', signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) {
        proxyAvailableCache = false;
        return false;
      }
      const data = await res.json();
      proxyAvailableCache = Boolean(data && data.proxy);
    } catch {
      proxyAvailableCache = false;
    }
    return proxyAvailableCache;
  }

  async function httpRequestJson(url, opts = {}) {
    if (window.Grafos.Net) return window.Grafos.Net.requestJson(url, opts);
    const settings = loadSettings();
    if (!settings.onlineMode) {
      const err = new Error('Modo Offline activo. Activa el Modo Online para consultar exploradores blockchain.');
      err.code = 'OFFLINE_MODE';
      throw err;
    }

    const method = (opts.method || 'GET').toUpperCase();
    const headers = opts.headers || {};
    const body = opts.body ?? null;

    const hasProxy = await detectProxy();
    if (hasProxy) {
      const resp = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, method, headers, body })
      });
      const text = await resp.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error(`Respuesta no JSON (${resp.status}) desde ${new URL(url).hostname}`);
      }
      if (!resp.ok) {
        throw new Error(parsed?.error || parsed?.message || `HTTP ${resp.status}`);
      }
      return parsed;
    }

    try {
      const fetchOpts = {
        method,
        headers: { Accept: 'application/json', ...headers }
      };
      if (method === 'POST' && body !== null) {
        fetchOpts.body = typeof body === 'string' ? body : JSON.stringify(body);
        if (!fetchOpts.headers['Content-Type']) fetchOpts.headers['Content-Type'] = 'application/json';
      }
      const resp = await fetch(url, fetchOpts);
      const text = await resp.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error(`Respuesta no JSON (${resp.status})`);
      }
      if (!resp.ok) {
        throw new Error(parsed?.message || parsed?.error || `HTTP ${resp.status}`);
      }
      return parsed;
    } catch (e) {
      if (e.name === 'TypeError') {
        throw new Error('La petición directa fue bloqueada por CORS o red. Ejecuta "python3 launch.py" para usar el proxy local sin CORS.');
      }
      throw e;
    }
  }

  async function httpGetJson(url) {
    return httpRequestJson(url, { method: 'GET' });
  }

  async function callJsonRpc(rpcUrl, method, params = []) {
    const data = await httpRequestJson(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: { jsonrpc: '2.0', id: 1, method, params }
    });
    if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));
    return data.result;
  }

  function detectCryptoString(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    if (/^0x[a-fA-F0-9]{40}$/.test(s)) {
      const hasLower = /[a-f]/.test(s.slice(2));
      const hasUpper = /[A-F]/.test(s.slice(2));
      return {
        kind: 'address',
        family: 'evm',
        defaultNetwork: 'eth',
        format: hasLower && hasUpper ? 'EVM (Checksum EIP-55)' : 'EVM (Hex 20 bytes)',
        normalized: s.toLowerCase(),
        display: s
      };
    }
    if (/^0x[a-fA-F0-9]{64}$/.test(s)) {
      return {
        kind: 'tx',
        family: 'evm',
        defaultNetwork: 'eth',
        format: 'EVM Transaction Hash',
        normalized: s.toLowerCase(),
        display: s
      };
    }
    if (/^bc1[a-z0-9]{25,87}$/i.test(s)) {
      return {
        kind: 'address',
        family: 'btc',
        defaultNetwork: 'btc',
        format: s.toLowerCase().startsWith('bc1p') ? 'Bitcoin Taproot (Bech32m)' : 'Bitcoin SegWit (Bech32)',
        normalized: s.toLowerCase(),
        display: s
      };
    }
    if (/^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(s)) {
      return {
        kind: 'address',
        family: 'btc',
        defaultNetwork: 'btc',
        format: s.startsWith('3') ? 'Bitcoin P2SH' : 'Bitcoin Legacy (P2PKH)',
        normalized: s,
        display: s
      };
    }
    if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(s)) {
      return {
        kind: 'address',
        family: 'tron',
        defaultNetwork: 'eth',
        format: 'TRON / TRC-20 (Base58Check)',
        normalized: s,
        display: s
      };
    }
    if (/^[a-fA-F0-9]{64}$/.test(s)) {
      return {
        kind: 'tx',
        family: 'btc',
        defaultNetwork: 'btc',
        format: 'Bitcoin TXID / SHA-256',
        normalized: s.toLowerCase(),
        display: s
      };
    }
    return null;
  }

  function formatUnits(rawVal, decimals = 18, maxFrac = 6) {
    const str = String(rawVal ?? '0').trim();
    if (!/^-?\d+$/.test(str)) return 0;
    const neg = str.startsWith('-');
    const digits = neg ? str.slice(1) : str;
    const dec = Math.max(0, Number(decimals) || 0);
    if (dec === 0) return Number(str);
    const padded = digits.padStart(dec + 1, '0');
    const intPart = padded.slice(0, padded.length - dec);
    const fracPart = padded.slice(padded.length - dec, padded.length - dec + Math.min(dec, maxFrac + 2));
    const num = Number(`${neg ? '-' : ''}${intPart}.${fracPart}`);
    return Number.isFinite(num) ? num : 0;
  }

  function formatAmountText(num, symbol) {
    const n = Number(num) || 0;
    let formatted;
    if (n === 0) formatted = '0';
    else if (Math.abs(n) < 0.0001) formatted = n.toExponential(2);
    else if (Math.abs(n) < 1) formatted = n.toFixed(5).replace(/0+$/, '').replace(/\.$/, '');
    else if (Math.abs(n) < 1000) formatted = n.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
    else formatted = n.toLocaleString('en-US', { maximumFractionDigits: 2 });
    return symbol ? `${formatted} ${symbol}` : formatted;
  }

  function shortHash(h, left = 6, right = 4) {
    const s = String(h || '');
    if (s.length <= left + right + 3) return s;
    return `${s.slice(0, left)}...${s.slice(-right)}`;
  }

  function tsToParts(unixSec) {
    const sec = Number(unixSec) || 0;
    if (!sec) return { date: '', datetime: '' };
    const iso = new Date(sec * 1000).toISOString();
    return { date: iso.slice(0, 10), datetime: `${iso.slice(0, 10)} ${iso.slice(11, 16)}` };
  }

  function identifyEntity(address) {
    const clean = String(address || '').trim().toLowerCase();
    return KNOWN_ENTITIES[clean] || null;
  }

  function decodeMethodLabel(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const lower = s.toLowerCase();
    if (KNOWN_SELECTORS[lower]) return KNOWN_SELECTORS[lower];
    return s;
  }

  function isLikelySpamTx(tx) {
    if (!tx) return false;
    if (tx.possibleSpam) return true;
    const sym = String(tx.asset || '').toLowerCase();
    const tName = String(tx.tokenName || '').toLowerCase();
    if (/https?:\/\/|\.com\b|\.io\b|\.org\b|\.net\b|\.xyz\b|claim|airdrop|voucher|reward/i.test(`${sym} ${tName}`)) {
      return true;
    }
    // Zero-value token transfers are very frequently address poisoning / spoof events
    if (tx.kind === 'token' && (Number(tx.value) || 0) === 0) return true;
    return false;
  }

  function formatUsd(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return '';
    if (n < 0.01) return '<$0.01';
    if (n < 1000) return `$${n.toFixed(2)}`;
    return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function ensureCryptoData(node) {
    if (!node.cryptoData || typeof node.cryptoData !== 'object' || Array.isArray(node.cryptoData)) {
      const detected = detectCryptoString(node.label);
      const ent = detected ? identifyEntity(node.label) : null;
      node.cryptoData = {
        network: detected?.defaultNetwork || 'eth',
        address: detected ? node.label.trim() : '',
        entityTag: ent ? ent.name : '',
        balance: '',
        nativeUsdValue: 0,
        tokensUsdValue: 0,
        totalPortfolioUsd: 0,
        contractName: '',
        isContract: false,
        txCount: 0,
        firstSeen: '',
        lastSeen: '',
        lastFetchedAt: '',
        providerUsed: '',
        gasFunder: null,
        cachedHoldings: [],
        cachedTxs: []
      };
    }
    if (!Array.isArray(node.cryptoData.cachedTxs)) node.cryptoData.cachedTxs = [];
    if (!Array.isArray(node.cryptoData.cachedHoldings)) node.cryptoData.cachedHoldings = [];
    if (!node.cryptoData.network) {
      const detected = detectCryptoString(node.cryptoData.address || node.label);
      node.cryptoData.network = detected?.defaultNetwork || 'eth';
    }
    return node.cryptoData;
  }

  function getNodeAddress(node) {
    const cd = node.cryptoData;
    const raw = (cd?.address || node.label || '').trim();
    return raw;
  }

  function getSearchableCryptoText(node) {
    const cd = node.cryptoData;
    if (!cd) return '';
    return [
      cd.network,
      cd.address,
      cd.entityTag,
      cd.balance,
      cd.contractName,
      ...(cd.cachedTxs || []).slice(0, 40).map(t => `${t.hash} ${t.from} ${t.to} ${t.asset}`)
    ].filter(Boolean).join(' ');
  }

  function getExternalLinks(value, networkId = 'eth') {
    const val = String(value || '').trim();
    if (!val) return [];
    const chain = CHAINS[networkId] || CHAINS.eth;
    const detected = detectCryptoString(val);

    if (chain.family === 'btc' || detected?.family === 'btc') {
      const path = detected?.kind === 'tx' ? 'tx' : 'address';
      return [
        { label: `Mempool.space (${path})`, href: `https://mempool.space/${path}/${val}` },
        { label: `Blockstream.info`, href: `https://blockstream.info/${path}/${val}` },
        { label: `OXT.me`, href: `https://oxt.me/${path}/${val}` }
      ];
    }

    if (detected?.family === 'tron') {
      return [
        { label: 'Tronscan', href: `https://tronscan.org/#/address/${val}` },
        { label: 'Arkham Intel', href: `https://platform.arkhamintelligence.com/explorer/address/${val}` }
      ];
    }

    if (detected?.kind === 'tx') {
      const links = [{ label: `${chain.name} Explorer (TX)`, href: `${chain.explorer}/tx/${val}` }];
      if (chain.blockscoutHost) links.push({ label: 'Blockscout (TX)', href: `https://${chain.blockscoutHost}/tx/${val}` });
      return links;
    }

    return [
      { label: `${chain.name} Explorer`, href: `${chain.explorer}/address/${val}` },
      { label: 'Arkham Intel', href: `https://platform.arkhamintelligence.com/explorer/address/${val}` },
      { label: 'DeBank Portfolio', href: `https://debank.com/profile/${val}` },
      { label: 'Breadcrumbs Graph', href: `https://www.breadcrumbs.app/reports/${val}` }
    ];
  }

  function buildEscanUrl(provider, chain, params, apiKey) {
    const qs = new URLSearchParams(params);
    if (provider === 'etherscan_v2') {
      qs.set('chainid', String(chain.chainId));
      if (apiKey) qs.set('apikey', apiKey);
      return `https://api.etherscan.io/v2/api?${qs.toString()}`;
    }
    if (provider === 'bscscan_legacy') {
      if (apiKey) qs.set('apikey', apiKey);
      return `https://api.bscscan.com/api?${qs.toString()}`;
    }
    if (provider === 'routescan') {
      return `https://api.routescan.io/v2/network/mainnet/evm/${chain.chainId}/etherscan/api?${qs.toString()}`;
    }
    throw new Error(`Proveedor desconocido: ${provider}`);
  }

  async function callEtherscanStyle(provider, chain, params, apiKey) {
    const url = buildEscanUrl(provider, chain, params, apiKey);
    const data = await httpGetJson(url);

    // JSON-RPC style result (e.g., proxy&action=eth_getTransactionByHash)
    if (Object.prototype.hasOwnProperty.call(data, 'jsonrpc')) {
      if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));
      return data.result;
    }

    if (data.status === '1') {
      return data.result;
    }

    const msg = String(data.message || '');
    const resStr = typeof data.result === 'string' ? data.result : '';
    if (/no transactions found|no internal transactions found|no token transfers found/i.test(msg + ' ' + resStr)) {
      return [];
    }
    const err = new Error(resStr || msg || 'Error de API del explorador');
    err.apiMessage = msg;
    err.apiResult = resStr;
    throw err;
  }

  function extractMethodName(tx) {
    if (tx.functionName) {
      return String(tx.functionName).split('(')[0].trim();
    }
    if (tx.methodId && tx.methodId !== '0x' && tx.methodId !== '0x00000000') {
      return tx.methodId;
    }
    if (tx.input && tx.input !== '0x' && tx.input.length >= 10) {
      return tx.input.slice(0, 10);
    }
    return '';
  }

  function normalizeEtherscanTxs(addressLower, chain, normalTxs, tokenTxs, internalTxs) {
    const out = [];
    const seen = new Set();

    const pushItem = (item) => {
      if (seen.has(item.id)) return;
      seen.add(item.id);
      out.push(item);
    };

    (normalTxs || []).forEach(tx => {
      const from = String(tx.from || '').toLowerCase();
      const to = String(tx.to || tx.contractAddress || '').toLowerCase();
      const val = formatUnits(tx.value || '0', chain.decimals);
      const { date, datetime } = tsToParts(tx.timeStamp);
      const dir = from === addressLower && to === addressLower ? 'self' : (from === addressLower ? 'out' : 'in');
      pushItem({
        id: `native:${tx.hash}`,
        hash: tx.hash,
        kind: 'native',
        timestamp: Number(tx.timeStamp) || 0,
        date,
        datetime,
        from,
        to,
        direction: dir,
        value: val,
        valueText: formatAmountText(val, chain.symbol),
        asset: chain.symbol,
        tokenName: chain.name,
        contractAddress: tx.contractAddress ? String(tx.contractAddress).toLowerCase() : '',
        method: extractMethodName(tx),
        isError: tx.isError === '1' || tx.txreceipt_status === '0',
        blockNumber: String(tx.blockNumber || '')
      });
    });

    (tokenTxs || []).forEach((tx, idx) => {
      const from = String(tx.from || '').toLowerCase();
      const to = String(tx.to || '').toLowerCase();
      const dec = Number(tx.tokenDecimal);
      const val = formatUnits(tx.value || '0', Number.isFinite(dec) ? dec : 18);
      const sym = String(tx.tokenSymbol || 'TOKEN').slice(0, 16);
      const { date, datetime } = tsToParts(tx.timeStamp);
      const dir = from === addressLower && to === addressLower ? 'self' : (from === addressLower ? 'out' : 'in');
      pushItem({
        id: `token:${tx.hash}:${tx.logIndex || idx}:${sym}`,
        hash: tx.hash,
        kind: 'token',
        timestamp: Number(tx.timeStamp) || 0,
        date,
        datetime,
        from,
        to,
        direction: dir,
        value: val,
        valueText: formatAmountText(val, sym),
        asset: sym,
        tokenName: String(tx.tokenName || sym),
        contractAddress: String(tx.contractAddress || '').toLowerCase(),
        method: 'Transfer',
        isError: false,
        blockNumber: String(tx.blockNumber || '')
      });
    });

    (internalTxs || []).forEach((tx, idx) => {
      const from = String(tx.from || '').toLowerCase();
      const to = String(tx.to || tx.contractAddress || '').toLowerCase();
      const val = formatUnits(tx.value || '0', chain.decimals);
      if (val === 0) return;
      const { date, datetime } = tsToParts(tx.timeStamp);
      const dir = from === addressLower && to === addressLower ? 'self' : (from === addressLower ? 'out' : 'in');
      pushItem({
        id: `internal:${tx.hash}:${tx.traceId || idx}`,
        hash: tx.hash,
        kind: 'internal',
        timestamp: Number(tx.timeStamp) || 0,
        date,
        datetime,
        from,
        to,
        direction: dir,
        value: val,
        valueText: formatAmountText(val, chain.symbol),
        asset: chain.symbol,
        tokenName: `${chain.name} (Interna)`,
        contractAddress: '',
        method: tx.type || 'call',
        isError: tx.isError === '1',
        blockNumber: String(tx.blockNumber || '')
      });
    });

    out.sort((a, b) => b.timestamp - a.timestamp);
    return out;
  }

  async function queryBlockscoutV2Wallet(addressLower, chain, limit) {
    if (!chain.blockscoutHost) throw new Error(`Blockscout no disponible para ${chain.name}`);
    const base = `https://${chain.blockscoutHost}/api/v2`;
    const addrInfo = await httpGetJson(`${base}/addresses/${addressLower}`);
    const [txResp, tokResp] = await Promise.all([
      httpGetJson(`${base}/addresses/${addressLower}/transactions`).catch(() => ({ items: [] })),
      httpGetJson(`${base}/addresses/${addressLower}/token-transfers`).catch(() => ({ items: [] }))
    ]);

    const out = [];
    (txResp.items || []).slice(0, limit).forEach(tx => {
      const from = String(tx.from?.hash || '').toLowerCase();
      const to = String(tx.to?.hash || tx.created_contract?.hash || '').toLowerCase();
      const val = formatUnits(tx.value || '0', chain.decimals);
      const ts = tx.timestamp ? Math.floor(Date.parse(tx.timestamp) / 1000) : 0;
      const { date, datetime } = tsToParts(ts);
      const dir = from === addressLower && to === addressLower ? 'self' : (from === addressLower ? 'out' : 'in');
      out.push({
        id: `native:${tx.hash}`,
        hash: tx.hash,
        kind: 'native',
        timestamp: ts,
        date,
        datetime,
        from,
        to,
        direction: dir,
        value: val,
        valueText: formatAmountText(val, chain.symbol),
        asset: chain.symbol,
        tokenName: chain.name,
        contractAddress: '',
        method: tx.method || '',
        isError: tx.status === 'error' || tx.result === 'reverted',
        blockNumber: String(tx.block_number || '')
      });
    });

    (tokResp.items || []).slice(0, limit).forEach((tx, idx) => {
      const from = String(tx.from?.hash || '').toLowerCase();
      const to = String(tx.to?.hash || '').toLowerCase();
      const dec = Number(tx.token?.decimals ?? tx.total?.decimals ?? 18);
      const val = formatUnits(tx.total?.value || '0', Number.isFinite(dec) ? dec : 18);
      const sym = String(tx.token?.symbol || 'TOKEN').slice(0, 16);
      const ts = tx.timestamp ? Math.floor(Date.parse(tx.timestamp) / 1000) : 0;
      const { date, datetime } = tsToParts(ts);
      const dir = from === addressLower && to === addressLower ? 'self' : (from === addressLower ? 'out' : 'in');
      out.push({
        id: `token:${tx.transaction_hash || tx.tx_hash}:${tx.log_index || idx}:${sym}`,
        hash: tx.transaction_hash || tx.tx_hash || '',
        kind: 'token',
        timestamp: ts,
        date,
        datetime,
        from,
        to,
        direction: dir,
        value: val,
        valueText: formatAmountText(val, sym),
        asset: sym,
        tokenName: String(tx.token?.name || sym),
        contractAddress: String(tx.token?.address || '').toLowerCase(),
        method: tx.method || 'Transfer',
        isError: false,
        blockNumber: String(tx.block_number || '')
      });
    });

    out.sort((a, b) => b.timestamp - a.timestamp);
    const bal = formatUnits(addrInfo.coin_balance || '0', chain.decimals);
    return {
      network: chain.id,
      address: addressLower,
      balanceWei: addrInfo.coin_balance || '0',
      balanceFormatted: formatAmountText(bal, chain.symbol),
      isContract: Boolean(addrInfo.is_contract),
      contractName: addrInfo.name || '',
      entityTag: addrInfo.public_tags?.[0]?.display_name || addrInfo.name || '',
      providerUsed: `Blockscout (${chain.blockscoutHost})`,
      txs: out
    };
  }

  function decodeAbiString(hex) {
    const clean = String(hex || '').replace(/^0x/, '');
    if (clean.length < 64) return '';
    try {
      // Dynamic string (offset 0x20, length, bytes)
      if (clean.length >= 128 && parseInt(clean.slice(0, 64), 16) === 32) {
        const len = parseInt(clean.slice(64, 128), 16);
        const bytesHex = clean.slice(128, 128 + len * 2);
        let out = '';
        for (let i = 0; i < bytesHex.length; i += 2) {
          const code = parseInt(bytesHex.slice(i, i + 2), 16);
          if (code >= 32 && code <= 126) out += String.fromCharCode(code);
        }
        return out.trim();
      }
      // Static bytes32 string
      let out = '';
      for (let i = 0; i < 64; i += 2) {
        const code = parseInt(clean.slice(i, i + 2), 16);
        if (code === 0) break;
        if (code >= 32 && code <= 126) out += String.fromCharCode(code);
      }
      return out.trim();
    } catch {
      return '';
    }
  }

  async function queryMoralisWallet(addressLower, chain, limit, apiKey) {
    if (!apiKey) throw new Error('Falta API key de Moralis');
    if (!chain.moralisChain) throw new Error(`Moralis no configurado para ${chain.name}`);
    const headers = { 'X-API-Key': apiKey };
    const [balResp, histResp] = await Promise.all([
      httpRequestJson(`https://deep-index.moralis.io/api/v2.2/${addressLower}/balance?chain=${chain.moralisChain}`, { headers }),
      httpRequestJson(`https://deep-index.moralis.io/api/v2.2/wallets/${addressLower}/history?chain=${chain.moralisChain}&order=DESC&limit=${Math.min(100, limit)}`, { headers })
    ]);

    const out = [];
    const seen = new Set();
    const pushItem = (it) => {
      if (!seen.has(it.id)) { seen.add(it.id); out.push(it); }
    };

    (histResp.result || []).forEach(tx => {
      const ts = tx.block_timestamp ? Math.floor(Date.parse(tx.block_timestamp) / 1000) : 0;
      const { date, datetime } = tsToParts(ts);
      const isErr = tx.receipt_status === '0';

      (tx.erc20_transfers || []).forEach((tr, idx) => {
        const from = String(tr.from_address || '').toLowerCase();
        const to = String(tr.to_address || '').toLowerCase();
        if (from !== addressLower && to !== addressLower) return;
        const val = tr.value_formatted !== undefined
          ? Number(tr.value_formatted)
          : formatUnits(tr.value || '0', Number(tr.token_decimals ?? 18));
        const sym = String(tr.token_symbol || 'TOKEN').slice(0, 16);
        const dir = from === addressLower && to === addressLower ? 'self' : (from === addressLower ? 'out' : 'in');
        pushItem({
          id: `token:${tx.hash}:${tr.log_index ?? idx}:${sym}`,
          hash: tx.hash,
          kind: 'token',
          timestamp: ts,
          date,
          datetime,
          from,
          to,
          direction: dir,
          value: val,
          valueText: formatAmountText(val, sym),
          asset: sym,
          tokenName: String(tr.token_name || sym),
          contractAddress: String(tr.address || '').toLowerCase(),
          method: tx.method_label || 'Transfer',
          isError: isErr,
          blockNumber: String(tx.block_number || '')
        });
      });

      const from = String(tx.from_address || '').toLowerCase();
      const to = String(tx.to_address || '').toLowerCase();
      const val = formatUnits(tx.value || '0', chain.decimals);
      if (val > 0 || !(tx.erc20_transfers || []).length) {
        const dir = from === addressLower && to === addressLower ? 'self' : (from === addressLower ? 'out' : 'in');
        pushItem({
          id: `native:${tx.hash}`,
          hash: tx.hash,
          kind: 'native',
          timestamp: ts,
          date,
          datetime,
          from,
          to,
          direction: dir,
          value: val,
          valueText: formatAmountText(val, chain.symbol),
          asset: chain.symbol,
          tokenName: chain.name,
          contractAddress: '',
          method: tx.method_label || '',
          isError: isErr,
          blockNumber: String(tx.block_number || '')
        });
      }
    });

    out.sort((a, b) => b.timestamp - a.timestamp);
    const balNum = formatUnits(balResp.balance || '0', chain.decimals);
    return {
      network: chain.id,
      address: addressLower,
      balanceWei: String(balResp.balance || '0'),
      balanceFormatted: formatAmountText(balNum, chain.symbol),
      isContract: false,
      contractName: '',
      entityTag: '',
      providerUsed: 'Moralis Web3 API',
      txs: out
    };
  }

  async function queryNodeRealWallet(addressLower, chain, limit, apiKey) {
    if (!apiKey) throw new Error('Falta API key de NodeReal');
    if (!chain.noderealHost) throw new Error(`NodeReal no configurado para ${chain.name}`);
    const url = `https://${chain.noderealHost}/v1/${apiKey}`;
    const maxHex = `0x${Math.min(100, limit).toString(16)}`;
    const [balHex, codeHex, outRes, inRes] = await Promise.all([
      callJsonRpc(url, 'eth_getBalance', [addressLower, 'latest']),
      callJsonRpc(url, 'eth_getCode', [addressLower, 'latest']),
      callJsonRpc(url, 'nr_getTransactionByAddress', [{
        category: ['external', '20'],
        address: addressLower,
        addressType: 'from',
        order: 'desc',
        maxCount: maxHex
      }]),
      callJsonRpc(url, 'nr_getTransactionByAddress', [{
        category: ['external', '20'],
        address: addressLower,
        addressType: 'to',
        order: 'desc',
        maxCount: maxHex
      }])
    ]);

    const out = [];
    const seen = new Set();
    const allTransfers = [...(outRes?.transfers || []), ...(inRes?.transfers || [])];
    allTransfers.forEach((tr, idx) => {
      const from = String(tr.from || '').toLowerCase();
      const to = String(tr.to || '').toLowerCase();
      const ts = Number(tr.blockTimeStamp) || 0;
      const { date, datetime } = tsToParts(ts);
      const isTok = tr.category === '20';
      const sym = String(tr.asset || (isTok ? 'TOKEN' : chain.symbol)).slice(0, 16);
      const val = Number(tr.value) || 0;
      const id = `${isTok ? 'token' : 'native'}:${tr.hash}:${idx}:${sym}`;
      if (seen.has(id)) return;
      seen.add(id);
      const dir = from === addressLower && to === addressLower ? 'self' : (from === addressLower ? 'out' : 'in');
      out.push({
        id,
        hash: tr.hash,
        kind: isTok ? 'token' : 'native',
        timestamp: ts,
        date,
        datetime,
        from,
        to,
        direction: dir,
        value: val,
        valueText: formatAmountText(val, sym),
        asset: sym,
        tokenName: sym,
        contractAddress: String(tr.rawContract?.address || '').toLowerCase(),
        method: isTok ? 'Transfer' : '',
        isError: false,
        blockNumber: tr.blockNum ? String(parseInt(tr.blockNum, 16)) : ''
      });
    });

    out.sort((a, b) => b.timestamp - a.timestamp);
    const balNum = formatUnits(BigInt(balHex || '0x0').toString(), chain.decimals);
    return {
      network: chain.id,
      address: addressLower,
      balanceWei: BigInt(balHex || '0x0').toString(),
      balanceFormatted: formatAmountText(balNum, chain.symbol),
      isContract: Boolean(codeHex && codeHex !== '0x'),
      contractName: '',
      entityTag: '',
      providerUsed: 'NodeReal / BSCTrace',
      txs: out
    };
  }

  async function queryAlchemyWallet(addressLower, chain, limit, apiKey) {
    if (!apiKey) throw new Error('Falta API key de Alchemy');
    if (!chain.alchemyHost) throw new Error(`Alchemy no configurado para ${chain.name}`);
    const url = `https://${chain.alchemyHost}/v2/${apiKey}`;
    const maxHex = `0x${Math.min(100, limit).toString(16)}`;
    const [balHex, codeHex, outRes, inRes] = await Promise.all([
      callJsonRpc(url, 'eth_getBalance', [addressLower, 'latest']),
      callJsonRpc(url, 'eth_getCode', [addressLower, 'latest']),
      callJsonRpc(url, 'alchemy_getAssetTransfers', [{
        fromBlock: '0x0',
        toBlock: 'latest',
        fromAddress: addressLower,
        category: ['external', 'erc20'],
        withMetadata: true,
        maxCount: maxHex,
        order: 'desc'
      }]),
      callJsonRpc(url, 'alchemy_getAssetTransfers', [{
        fromBlock: '0x0',
        toBlock: 'latest',
        toAddress: addressLower,
        category: ['external', 'erc20'],
        withMetadata: true,
        maxCount: maxHex,
        order: 'desc'
      }])
    ]);

    const out = [];
    const seen = new Set();
    [...(outRes?.transfers || []), ...(inRes?.transfers || [])].forEach((tr, idx) => {
      const from = String(tr.from || '').toLowerCase();
      const to = String(tr.to || '').toLowerCase();
      const ts = tr.metadata?.blockTimestamp ? Math.floor(Date.parse(tr.metadata.blockTimestamp) / 1000) : 0;
      const { date, datetime } = tsToParts(ts);
      const isTok = tr.category === 'erc20';
      const sym = String(tr.asset || (isTok ? 'TOKEN' : chain.symbol)).slice(0, 16);
      const val = Number(tr.value) || 0;
      const id = `${isTok ? 'token' : 'native'}:${tr.hash}:${tr.uniqueId || idx}`;
      if (seen.has(id)) return;
      seen.add(id);
      const dir = from === addressLower && to === addressLower ? 'self' : (from === addressLower ? 'out' : 'in');
      out.push({
        id,
        hash: tr.hash,
        kind: isTok ? 'token' : 'native',
        timestamp: ts,
        date,
        datetime,
        from,
        to,
        direction: dir,
        value: val,
        valueText: formatAmountText(val, sym),
        asset: sym,
        tokenName: sym,
        contractAddress: String(tr.rawContract?.address || '').toLowerCase(),
        method: isTok ? 'Transfer' : '',
        isError: false,
        blockNumber: tr.blockNum ? String(parseInt(tr.blockNum, 16)) : ''
      });
    });

    out.sort((a, b) => b.timestamp - a.timestamp);
    const balNum = formatUnits(BigInt(balHex || '0x0').toString(), chain.decimals);
    return {
      network: chain.id,
      address: addressLower,
      balanceWei: BigInt(balHex || '0x0').toString(),
      balanceFormatted: formatAmountText(balNum, chain.symbol),
      isContract: Boolean(codeHex && codeHex !== '0x'),
      contractName: '',
      entityTag: '',
      providerUsed: 'Alchemy Asset Transfers',
      txs: out
    };
  }

  async function queryPublicRpcWallet(addressLower, chain) {
    const rpcs = chain.rpcUrls || [];
    if (!rpcs.length) throw new Error(`Sin RPC público para ${chain.name}`);
    const paddedAddr = `0x000000000000000000000000${addressLower.slice(2)}`;
    let lastErr = null;

    for (const rpcUrl of rpcs) {
      try {
        const [balHex, nonceHex, codeHex, blockHex] = await Promise.all([
          callJsonRpc(rpcUrl, 'eth_getBalance', [addressLower, 'latest']),
          callJsonRpc(rpcUrl, 'eth_getTransactionCount', [addressLower, 'latest']),
          callJsonRpc(rpcUrl, 'eth_getCode', [addressLower, 'latest']),
          callJsonRpc(rpcUrl, 'eth_blockNumber', [])
        ]);

        const latestBlock = parseInt(blockHex, 16);
        const nonce = parseInt(nonceHex || '0x0', 16);
        const balWei = BigInt(balHex || '0x0').toString();
        const balNum = formatUnits(balWei, chain.decimals);
        const isContract = Boolean(codeHex && codeHex !== '0x');

        // Scan recent 9,000 blocks in 3,000-block chunks for BEP-20/ERC-20 Transfer logs
        const logs = [];
        const chunk = 3000;
        for (let i = 0; i < 3; i++) {
          const toBlk = latestBlock - i * chunk;
          const fromBlk = Math.max(0, toBlk - chunk + 1);
          if (toBlk < 0) break;
          const [inLogs, outLogs] = await Promise.all([
            callJsonRpc(rpcUrl, 'eth_getLogs', [{
              fromBlock: `0x${fromBlk.toString(16)}`,
              toBlock: `0x${toBlk.toString(16)}`,
              topics: [ERC20_TRANSFER_TOPIC, null, paddedAddr]
            }]).catch(() => []),
            callJsonRpc(rpcUrl, 'eth_getLogs', [{
              fromBlock: `0x${fromBlk.toString(16)}`,
              toBlock: `0x${toBlk.toString(16)}`,
              topics: [ERC20_TRANSFER_TOPIC, paddedAddr, null]
            }]).catch(() => [])
          ]);
          logs.push(...(inLogs || []), ...(outLogs || []));
        }

        // Resolve token metadata and block timestamps for matched logs
        const tokenContracts = [...new Set(logs.map(l => String(l.address || '').toLowerCase()).filter(Boolean))].slice(0, 15);
        const tokenMeta = new Map();
        await Promise.all(tokenContracts.map(async cAddr => {
          const [symHex, decHex] = await Promise.all([
            callJsonRpc(rpcUrl, 'eth_call', [{ to: cAddr, data: '0x95d89b41' }, 'latest']).catch(() => '0x'),
            callJsonRpc(rpcUrl, 'eth_call', [{ to: cAddr, data: '0x313ce567' }, 'latest']).catch(() => '0x')
          ]);
          const sym = decodeAbiString(symHex) || 'TOKEN';
          const dec = decHex && decHex !== '0x' ? parseInt(decHex, 16) : 18;
          tokenMeta.set(cAddr, { symbol: sym.slice(0, 16), decimals: Number.isFinite(dec) && dec <= 36 ? dec : 18 });
        }));

        const uniqueBlocks = [...new Set(logs.map(l => l.blockNumber).filter(Boolean))].slice(0, 20);
        const blockTimes = new Map();
        await Promise.all(uniqueBlocks.map(async bHex => {
          const blk = await callJsonRpc(rpcUrl, 'eth_getBlockByNumber', [bHex, false]).catch(() => null);
          if (blk?.timestamp) blockTimes.set(bHex, parseInt(blk.timestamp, 16));
        }));

        const out = [];
        const seen = new Set();
        logs.forEach((lg, idx) => {
          if (!lg.topics || lg.topics.length < 3) return;
          const from = `0x${lg.topics[1].slice(-40).toLowerCase()}`;
          const to = `0x${lg.topics[2].slice(-40).toLowerCase()}`;
          const cAddr = String(lg.address || '').toLowerCase();
          const meta = tokenMeta.get(cAddr) || { symbol: 'TOKEN', decimals: 18 };
          const rawVal = lg.data && lg.data !== '0x' ? BigInt(lg.data).toString() : '0';
          const val = formatUnits(rawVal, meta.decimals);
          const ts = blockTimes.get(lg.blockNumber) || 0;
          const { date, datetime } = tsToParts(ts);
          const id = `token:${lg.transactionHash}:${lg.logIndex || idx}`;
          if (seen.has(id)) return;
          seen.add(id);
          const dir = from === addressLower && to === addressLower ? 'self' : (from === addressLower ? 'out' : 'in');
          out.push({
            id,
            hash: lg.transactionHash,
            kind: 'token',
            timestamp: ts,
            date,
            datetime,
            from,
            to,
            direction: dir,
            value: val,
            valueText: formatAmountText(val, meta.symbol),
            asset: meta.symbol,
            tokenName: meta.symbol,
            contractAddress: cAddr,
            method: 'Transfer',
            isError: false,
            blockNumber: lg.blockNumber ? String(parseInt(lg.blockNumber, 16)) : ''
          });
        });

        out.sort((a, b) => b.timestamp - a.timestamp);
        return {
          network: chain.id,
          address: addressLower,
          balanceWei: balWei,
          balanceFormatted: formatAmountText(balNum, chain.symbol),
          isContract,
          contractName: '',
          entityTag: '',
          nonce,
          providerUsed: `JSON-RPC Público (${new URL(rpcUrl).hostname})`,
          notice: `Consulta vía RPC público sin API key: Balance (${formatAmountText(balNum, chain.symbol)}) y ${nonce} TXs salientes confirmadas en cadena. El escaneo RPC solo cubre los últimos 9,000 bloques (${out.length} transfers BEP-20/ERC-20 recientes). Para historial completo en ${chain.name}, añade una key gratuita de Moralis, NodeReal o Alchemy en APIs, o importa el CSV descargado desde ${chain.explorer}.`,
          txs: out
        };
      } catch (err) {
        if (err.code === 'OFFLINE_MODE') throw err;
        lastErr = err;
      }
    }

    throw lastErr || new Error(`No se pudo conectar al RPC público de ${chain.name}`);
  }

  function parseExplorerCsvToWalletResult(csvText, addressHint = '', networkId = 'bsc') {
    const Tools = window.Grafos.OsintTools;
    if (!Tools) throw new Error('OsintTools no disponible');
    const rows = Tools.parseDelimited(csvText);
    if (rows.length < 2) throw new Error('El CSV debe contener cabecera y al menos una transacción.');

    const headers = rows[0].map(h => h.toLowerCase().trim());
    const findCol = (preds) => headers.findIndex(h => preds.some(p => h.includes(p)));

    const iHash = findCol(['txhash', 'transaction hash', 'hash']);
    const iTs = findCol(['unixtimestamp', 'timestamp']);
    const iDate = findCol(['datetime', 'date']);
    const iFrom = findCol(['from']);
    const iTo = findCol(['to']);
    const iValIn = findCol(['value_in']);
    const iValOut = findCol(['value_out']);
    const iQty = findCol(['quantity', 'value', 'amount']);
    const iTokenSym = findCol(['tokensymbol', 'symbol', 'token']);
    const iTokenName = findCol(['tokenname']);
    const iContract = findCol(['contractaddress']);
    const iMethod = findCol(['method']);
    const iErr = findCol(['iserror', 'status']);
    const iBlock = findCol(['blockno', 'block']);

    if (iFrom < 0 || iTo < 0) {
      throw new Error('No se reconocen las columnas From/To de BscScan/Etherscan en el CSV.');
    }

    const dataRows = rows.slice(1);
    let targetAddr = String(addressHint || '').trim().toLowerCase();
    if (!/^0x[a-f0-9]{40}$/.test(targetAddr)) {
      const freq = new Map();
      dataRows.forEach(r => {
        [r[iFrom], r[iTo]].forEach(a => {
          const clean = String(a || '').trim().toLowerCase();
          if (/^0x[a-f0-9]{40}$/.test(clean)) freq.set(clean, (freq.get(clean) || 0) + 1);
        });
      });
      targetAddr = [...freq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    }
    if (!targetAddr) throw new Error('Indica la dirección de la wallet objetivo para determinar entradas/salidas.');

    const chain = CHAINS[networkId] || CHAINS.bsc;
    const isTokenCsv = iTokenSym >= 0 || iQty >= 0;
    const out = [];

    dataRows.forEach((r, idx) => {
      const from = String(r[iFrom] || '').trim().toLowerCase();
      const to = String(r[iTo] || '').trim().toLowerCase();
      if (!from && !to) return;
      const hash = iHash >= 0 ? String(r[iHash] || '').trim() : `csv_${idx}`;
      const ts = iTs >= 0 ? Number(r[iTs]) || 0 : (iDate >= 0 ? Math.floor(Date.parse(r[iDate]) / 1000) || 0 : 0);
      const { date, datetime } = ts ? tsToParts(ts) : { date: String(r[iDate] || '').slice(0, 10), datetime: String(r[iDate] || '') };
      const dir = from === targetAddr && to === targetAddr ? 'self' : (from === targetAddr ? 'out' : 'in');

      let val = 0;
      if (iValIn >= 0 || iValOut >= 0) {
        const vIn = parseFloat(String(r[iValIn] || '0').replace(/,/g, '')) || 0;
        const vOut = parseFloat(String(r[iValOut] || '0').replace(/,/g, '')) || 0;
        val = dir === 'out' ? (vOut || vIn) : (vIn || vOut);
      } else if (iQty >= 0) {
        val = parseFloat(String(r[iQty] || '0').replace(/,/g, '')) || 0;
      }

      const sym = iTokenSym >= 0 && r[iTokenSym] ? String(r[iTokenSym]).trim().slice(0, 16) : chain.symbol;
      const kind = isTokenCsv && sym !== chain.symbol ? 'token' : 'native';

      out.push({
        id: `csv:${hash}:${idx}:${sym}`,
        hash,
        kind,
        timestamp: ts,
        date,
        datetime,
        from,
        to,
        direction: dir,
        value: val,
        valueText: formatAmountText(val, sym),
        asset: sym,
        tokenName: iTokenName >= 0 ? String(r[iTokenName] || sym) : sym,
        contractAddress: iContract >= 0 ? String(r[iContract] || '').toLowerCase() : '',
        method: iMethod >= 0 ? String(r[iMethod] || '') : '',
        isError: iErr >= 0 ? /err|fail|1/i.test(String(r[iErr] || '')) : false,
        blockNumber: iBlock >= 0 ? String(r[iBlock] || '') : ''
      });
    });

    out.sort((a, b) => b.timestamp - a.timestamp);
    return {
      network: chain.id,
      address: targetAddr,
      balanceWei: '0',
      balanceNum: 0,
      balanceFormatted: 'Importado CSV',
      isContract: false,
      contractName: '',
      entityTag: identifyEntity(targetAddr)?.name || '',
      providerUsed: 'CSV Export (BscScan / Etherscan)',
      holdings: [],
      txs: out
    };
  }

  async function queryEvmWallet(address, networkId = 'eth', opts = {}) {
    const chain = CHAINS[networkId];
    if (!chain || chain.family !== 'evm') throw new Error(`Red EVM no soportada: ${networkId}`);
    const addressLower = address.trim().toLowerCase();
    if (!/^0x[a-f0-9]{40}$/.test(addressLower)) {
      throw new Error('Dirección EVM inválida (debe empezar por 0x y tener 42 caracteres).');
    }

    const limit = Math.min(200, Math.max(5, Number(opts.limit) || 50));
    const includeInternal = opts.includeInternal !== false;
    const includeTokens = opts.includeTokens !== false;
    const settings = loadSettings();

    // Determine ordered providers to attempt
    const candidates = [];
    const keyForChain = chain.id === 'bsc'
      ? (settings.etherscanKey || settings.bscscanKey)
      : settings.etherscanKey;

    if (settings.preferredProvider === 'etherscan_v2') {
      candidates.push({ provider: 'etherscan_v2', key: keyForChain, label: 'Etherscan API V2' });
    } else if (settings.preferredProvider === 'moralis') {
      candidates.push({ provider: 'moralis', key: settings.moralisKey, label: 'Moralis Web3 API' });
    } else if (settings.preferredProvider === 'nodereal') {
      candidates.push({ provider: 'nodereal', key: settings.noderealKey, label: 'NodeReal / BSCTrace' });
    } else if (settings.preferredProvider === 'alchemy') {
      candidates.push({ provider: 'alchemy', key: settings.alchemyKey, label: 'Alchemy' });
    } else if (settings.preferredProvider === 'routescan') {
      candidates.push({ provider: 'routescan', key: '', label: 'Routescan (sin key)' });
    } else if (settings.preferredProvider === 'blockscout') {
      candidates.push({ provider: 'blockscout_v2', key: '', label: 'Blockscout V2' });
    } else if (settings.preferredProvider === 'rpc') {
      candidates.push({ provider: 'public_rpc', key: '', label: 'JSON-RPC Público (sin key)' });
    } else {
      // Auto mode: prioritize configured free-tier / paid keys, then valid keyless fallbacks per chain
      if (keyForChain) {
        candidates.push({ provider: 'etherscan_v2', key: keyForChain, label: 'Etherscan API V2' });
      }
      if (settings.moralisKey && chain.moralisChain) {
        candidates.push({ provider: 'moralis', key: settings.moralisKey, label: 'Moralis Web3 API' });
      }
      if (settings.noderealKey && chain.noderealHost) {
        candidates.push({ provider: 'nodereal', key: settings.noderealKey, label: 'NodeReal / BSCTrace' });
      }
      if (settings.alchemyKey && chain.alchemyHost) {
        candidates.push({ provider: 'alchemy', key: settings.alchemyKey, label: 'Alchemy' });
      }
      if (chain.blockscoutHost) {
        candidates.push({ provider: 'blockscout_v2', key: '', label: 'Blockscout V2 (sin key)' });
      }
      if (chain.routescanSupported) {
        candidates.push({ provider: 'routescan', key: '', label: 'Routescan (sin key)' });
      }
      if (chain.rpcUrls && chain.rpcUrls.length) {
        candidates.push({ provider: 'public_rpc', key: '', label: 'JSON-RPC Público (sin key)' });
      }
    }

    const errors = [];
    for (const cand of candidates) {
      try {
        if (cand.provider === 'moralis') {
          return await queryMoralisWallet(addressLower, chain, limit, cand.key);
        }
        if (cand.provider === 'nodereal') {
          return await queryNodeRealWallet(addressLower, chain, limit, cand.key);
        }
        if (cand.provider === 'alchemy') {
          return await queryAlchemyWallet(addressLower, chain, limit, cand.key);
        }
        if (cand.provider === 'blockscout_v2') {
          return await queryBlockscoutV2Wallet(addressLower, chain, limit);
        }
        if (cand.provider === 'public_rpc') {
          const rpcRes = await queryPublicRpcWallet(addressLower, chain);
          if (errors.length > 0) {
            rpcRes.notice = `${rpcRes.notice}\n(Nota previa: ${errors[0]})`;
          }
          return rpcRes;
        }

        const balRaw = await callEtherscanStyle(cand.provider, chain, {
          module: 'account',
          action: 'balance',
          address: addressLower,
          tag: 'latest'
        }, cand.key);

        const normalTxs = await callEtherscanStyle(cand.provider, chain, {
          module: 'account',
          action: 'txlist',
          address: addressLower,
          startblock: '0',
          endblock: '99999999',
          page: '1',
          offset: String(limit),
          sort: 'desc'
        }, cand.key);

        const tokenTxs = includeTokens
          ? await callEtherscanStyle(cand.provider, chain, {
            module: 'account',
            action: 'tokentx',
            address: addressLower,
            startblock: '0',
            endblock: '99999999',
            page: '1',
            offset: String(limit),
            sort: 'desc'
          }, cand.key).catch(() => [])
          : [];

        const internalTxs = includeInternal
          ? await callEtherscanStyle(cand.provider, chain, {
            module: 'account',
            action: 'txlistinternal',
            address: addressLower,
            startblock: '0',
            endblock: '99999999',
            page: '1',
            offset: String(limit),
            sort: 'desc'
          }, cand.key).catch(() => [])
          : [];

        let contractName = '';
        let isContract = false;
        const srcRes = await callEtherscanStyle(cand.provider, chain, {
          module: 'contract',
          action: 'getsourcecode',
          address: addressLower
        }, cand.key).catch(() => null);
        if (Array.isArray(srcRes) && srcRes[0]) {
          contractName = String(srcRes[0].ContractName || '').trim();
          isContract = Boolean(contractName || (srcRes[0].ABI && srcRes[0].ABI !== 'Contract source code not verified'));
        }

        const txs = normalizeEtherscanTxs(addressLower, chain, normalTxs, tokenTxs, internalTxs);
        const balNum = formatUnits(balRaw || '0', chain.decimals);
        return {
          network: chain.id,
          address: addressLower,
          balanceWei: String(balRaw || '0'),
          balanceNum: balNum,
          balanceFormatted: formatAmountText(balNum, chain.symbol),
          isContract,
          contractName,
          entityTag: contractName || identifyEntity(addressLower)?.name || '',
          providerUsed: cand.label,
          txs
        };
      } catch (err) {
        if (err.code === 'OFFLINE_MODE') throw err;
        errors.push(`${cand.label}: ${err.message}`);
      }
    }

    throw new Error(`No se pudo consultar ${chain.name}. Detalles:\n• ${errors.join('\n• ')}`);
  }

  async function fetchTokenHoldings(addressLower, chain, txs = []) {
    const settings = loadSettings();
    const holdingsMap = new Map();
    const addHolding = (h) => {
      const cAddr = String(h.address || '').toLowerCase();
      if (!cAddr) return;
      const bal = Number(h.balance) || 0;
      if (bal <= 0) return;
      if (!holdingsMap.has(cAddr)) {
        holdingsMap.set(cAddr, {
          address: cAddr,
          symbol: String(h.symbol || 'TOKEN').slice(0, 16),
          name: String(h.name || h.symbol || 'Token'),
          decimals: Number(h.decimals ?? 18),
          balance: bal,
          balanceFormatted: formatAmountText(bal, String(h.symbol || 'TOKEN').slice(0, 16)),
          usdPrice: Number(h.usdPrice) || 0,
          usdValue: Number(h.usdValue) || 0,
          possibleSpam: Boolean(h.possibleSpam) || isLikelySpamTx({ kind: 'token', asset: h.symbol, tokenName: h.name, value: bal })
        });
      }
    };

    // 1. Moralis native ERC-20 holdings (also flags possible_spam)
    if (settings.moralisKey && chain.moralisChain) {
      try {
        const list = await httpRequestJson(
          `https://deep-index.moralis.io/api/v2.2/${addressLower}/erc20?chain=${chain.moralisChain}`,
          { headers: { 'X-API-Key': settings.moralisKey } }
        );
        if (Array.isArray(list)) {
          list.forEach(t => {
            const dec = Number(t.decimals ?? 18);
            const bal = formatUnits(t.balance || '0', Number.isFinite(dec) ? dec : 18);
            addHolding({
              address: t.token_address,
              symbol: t.symbol,
              name: t.name,
              decimals: dec,
              balance: bal,
              possibleSpam: Boolean(t.possible_spam)
            });
          });
          return [...holdingsMap.values()];
        }
      } catch { /* fall through */ }
    }

    // 2. NodeReal nr_getTokenHoldings (great for BSC)
    if (settings.noderealKey && chain.noderealHost) {
      try {
        const nr = await callJsonRpc(
          `https://${chain.noderealHost}/v1/${settings.noderealKey}`,
          'nr_getTokenHoldings',
          [addressLower, '0x1', '0x64']
        );
        if (Array.isArray(nr?.details)) {
          nr.details.forEach(t => {
            const dec = Number(t.tokenDecimals ?? 18);
            const raw = t.tokenBalance ? BigInt(t.tokenBalance).toString() : '0';
            const bal = formatUnits(raw, Number.isFinite(dec) ? dec : 18);
            addHolding({
              address: t.tokenAddress,
              symbol: t.tokenSymbol,
              name: t.tokenName,
              decimals: dec,
              balance: bal
            });
          });
          return [...holdingsMap.values()];
        }
      } catch { /* fall through */ }
    }

    // 3. Blockscout V2 token-balances (keyless for ETH/L2)
    if (chain.blockscoutHost) {
      try {
        const items = await httpGetJson(`https://${chain.blockscoutHost}/api/v2/addresses/${addressLower}/token-balances`);
        if (Array.isArray(items)) {
          items.forEach(it => {
            const dec = Number(it.token?.decimals ?? 18);
            const bal = formatUnits(it.value || '0', Number.isFinite(dec) ? dec : 18);
            const price = Number(it.token?.exchange_rate) || 0;
            addHolding({
              address: it.token?.address,
              symbol: it.token?.symbol,
              name: it.token?.name,
              decimals: dec,
              balance: bal,
              usdPrice: price,
              usdValue: price ? bal * price : 0
            });
          });
          return [...holdingsMap.values()];
        }
      } catch { /* fall through */ }
    }

    // 4. Keyless Public JSON-RPC balanceOf scan across popular tokens + contracts seen in TXs
    const rpcs = chain.rpcUrls || [];
    if (!rpcs.length) return [];

    const tokenCandidates = new Map();
    (POPULAR_TOKENS[chain.id] || []).forEach(t => {
      tokenCandidates.set(t.address.toLowerCase(), { ...t, address: t.address.toLowerCase() });
    });
    (txs || []).forEach(tx => {
      if (tx.kind === 'token' && tx.contractAddress && !isLikelySpamTx(tx)) {
        const c = tx.contractAddress.toLowerCase();
        if (!tokenCandidates.has(c)) {
          tokenCandidates.set(c, { address: c, symbol: tx.asset || 'TOKEN', name: tx.tokenName || tx.asset || 'Token', decimals: null });
        }
      }
    });

    const targets = [...tokenCandidates.values()].slice(0, 28);
    if (!targets.length) return [];

    const callData = `0x70a08231000000000000000000000000${addressLower.slice(2)}`;
    for (const rpcUrl of rpcs) {
      try {
        await Promise.all(targets.map(async tok => {
          const balHex = await callJsonRpc(rpcUrl, 'eth_call', [{ to: tok.address, data: callData }, 'latest']).catch(() => '0x0');
          if (!balHex || balHex === '0x' || balHex === '0x0') return;
          let rawBig;
          try { rawBig = BigInt(balHex); } catch { return; }
          if (rawBig <= 0n) return;

          let dec = tok.decimals;
          let sym = tok.symbol;
          if (dec === null || dec === undefined) {
            const [decHex, symHex] = await Promise.all([
              callJsonRpc(rpcUrl, 'eth_call', [{ to: tok.address, data: '0x313ce567' }, 'latest']).catch(() => '0x'),
              callJsonRpc(rpcUrl, 'eth_call', [{ to: tok.address, data: '0x95d89b41' }, 'latest']).catch(() => '0x')
            ]);
            dec = decHex && decHex !== '0x' ? parseInt(decHex, 16) : 18;
            if (!Number.isFinite(dec) || dec > 36) dec = 18;
            const decodedSym = decodeAbiString(symHex);
            if (decodedSym) sym = decodedSym;
          }
          const bal = formatUnits(rawBig.toString(), dec);
          addHolding({ address: tok.address, symbol: sym, name: tok.name || sym, decimals: dec, balance: bal });
        }));
        break;
      } catch { /* try next rpc */ }
    }

    return [...holdingsMap.values()];
  }

  async function fetchUsdPrices(networkId, contractAddresses = [], online = true) {
    const prices = {}; // key: lower contract address or '__NATIVE__'
    const now = Date.now();
    const nativeKey = COINGECKO_NATIVE[networkId];
    const llamaPrefix = DEFILLAMA_CHAIN[networkId];
    const coinsToFetch = [];

    const checkCache = (cacheKey, outKey) => {
      const hit = priceCache.get(cacheKey);
      if (hit && now - hit.ts < 300000) {
        prices[outKey] = hit.price;
        return true;
      }
      return false;
    };

    if (nativeKey && !checkCache(nativeKey, '__NATIVE__')) {
      coinsToFetch.push({ query: nativeKey, outKey: '__NATIVE__', cacheKey: nativeKey });
    }
    if (llamaPrefix) {
      [...new Set(contractAddresses.map(a => String(a || '').toLowerCase()).filter(a => /^0x[a-f0-9]{40}$/.test(a)))].slice(0, 35).forEach(addr => {
        const q = `${llamaPrefix}:${addr}`;
        if (!checkCache(q, addr)) {
          coinsToFetch.push({ query: q, outKey: addr, cacheKey: q });
        }
      });
    }

    if (online && coinsToFetch.length > 0) {
      try {
        const listParam = coinsToFetch.map(c => c.query).join(',');
        const resp = await httpGetJson(`https://coins.llama.fi/prices/current/${listParam}`);
        const coins = resp?.coins || {};
        coinsToFetch.forEach(c => {
          const p = Number(coins[c.query]?.price);
          if (Number.isFinite(p) && p > 0) {
            prices[c.outKey] = p;
            priceCache.set(c.cacheKey, { price: p, ts: now });
          }
        });
      } catch { /* price enrichment is best-effort */ }
    }

    return prices;
  }

  async function enrichWalletResult(res, { fetchPrices = true } = {}) {
    if (!res) return res;
    const chain = CHAINS[res.network] || CHAINS.eth;
    const txs = res.txs || [];
    const holdings = res.holdings || [];

    // Collect contract addresses for pricing
    const contracts = [
      ...holdings.filter(h => !h.possibleSpam).map(h => h.address),
      ...txs.filter(t => t.kind === 'token' && t.contractAddress && !isLikelySpamTx(t)).map(t => t.contractAddress)
    ];

    const settings = loadSettings();
    const prices = await fetchUsdPrices(res.network, contracts, fetchPrices && settings.onlineMode);
    const nativePrice = prices.__NATIVE__ || 0;

    // Enrich TXs with spam flags, decoded methods, entity labels, and USD value
    txs.forEach(tx => {
      if (tx.method) tx.method = decodeMethodLabel(tx.method);
      tx.isSpam = isLikelySpamTx(tx);
      const cpAddr = tx.direction === 'out' ? tx.to : tx.from;
      const cpEnt = identifyEntity(cpAddr);
      if (cpEnt) tx.counterpartyEntity = cpEnt;

      if (tx.isSpam) {
        tx.usdValue = 0;
        tx.usdText = '';
        return;
      }
      let unitPrice = 0;
      if (tx.kind === 'native' || tx.kind === 'internal') {
        unitPrice = nativePrice;
      } else if (tx.contractAddress && prices[tx.contractAddress.toLowerCase()]) {
        unitPrice = prices[tx.contractAddress.toLowerCase()];
      } else if (STABLE_SYMBOLS.has(String(tx.asset || '').toUpperCase())) {
        unitPrice = 1;
      }
      if (unitPrice > 0 && tx.value > 0) {
        tx.usdValue = tx.value * unitPrice;
        tx.usdText = formatUsd(tx.usdValue);
      } else {
        tx.usdValue = 0;
        tx.usdText = '';
      }
    });

    // Enrich holdings with USD prices
    let tokensUsd = 0;
    holdings.forEach(h => {
      if (h.possibleSpam) {
        h.usdPrice = 0;
        h.usdValue = 0;
        return;
      }
      const p = h.usdPrice || prices[h.address] || (STABLE_SYMBOLS.has(String(h.symbol || '').toUpperCase()) ? 1 : 0);
      h.usdPrice = p;
      h.usdValue = p > 0 ? h.balance * p : 0;
      tokensUsd += h.usdValue;
    });
    holdings.sort((a, b) => (b.usdValue || 0) - (a.usdValue || 0) || (b.balance || 0) - (a.balance || 0));

    const balNum = res.balanceNum !== undefined
      ? Number(res.balanceNum)
      : formatUnits(res.balanceWei || '0', chain.decimals);
    const nativeUsd = nativePrice > 0 && balNum > 0 ? balNum * nativePrice : 0;

    res.holdings = holdings;
    res.nativeUsdValue = nativeUsd;
    res.tokensUsdValue = tokensUsd;
    res.totalPortfolioUsd = nativeUsd + tokensUsd;
    return res;
  }

  async function findGasFunder(address, networkId = 'eth') {
    const chain = CHAINS[networkId] || CHAINS.eth;
    if (chain.family !== 'evm') throw new Error('Gas Funder aplica solo a redes EVM.');
    const addressLower = address.trim().toLowerCase();
    const settings = loadSettings();
    const keyForChain = chain.id === 'bsc'
      ? (settings.etherscanKey || settings.bscscanKey)
      : settings.etherscanKey;

    const toResult = (tx, provider) => {
      const from = String(tx.from || '').toLowerCase();
      const val = tx.valueNum !== undefined ? tx.valueNum : formatUnits(tx.value || '0', chain.decimals);
      const { date, datetime } = tsToParts(tx.timeStamp);
      return {
        hash: tx.hash,
        from,
        to: addressLower,
        value: val,
        valueText: formatAmountText(val, chain.symbol),
        date,
        datetime,
        entity: identifyEntity(from),
        providerUsed: provider
      };
    };

    // 1. Etherscan V2 / Routescan (sort=asc directly gets the first TX!)
    if (keyForChain) {
      try {
        const list = await callEtherscanStyle('etherscan_v2', chain, {
          module: 'account',
          action: 'txlist',
          address: addressLower,
          startblock: '0',
          endblock: '99999999',
          page: '1',
          offset: '10',
          sort: 'asc'
        }, keyForChain);
        const firstIn = (list || []).find(t => String(t.to || '').toLowerCase() === addressLower && Number(t.value || 0) > 0) || list?.[0];
        if (firstIn) return toResult(firstIn, 'Etherscan V2');
      } catch (e) {
        if (e.code === 'OFFLINE_MODE') throw e;
      }
    }

    // 2. Moralis (order=ASC)
    if (settings.moralisKey && chain.moralisChain) {
      try {
        const hist = await httpRequestJson(
          `https://deep-index.moralis.io/api/v2.2/wallets/${addressLower}/history?chain=${chain.moralisChain}&order=ASC&limit=10`,
          { headers: { 'X-API-Key': settings.moralisKey } }
        );
        const firstIn = (hist.result || []).find(t => String(t.to_address || '').toLowerCase() === addressLower && Number(t.value || 0) > 0) || hist.result?.[0];
        if (firstIn) {
          const ts = firstIn.block_timestamp ? Math.floor(Date.parse(firstIn.block_timestamp) / 1000) : 0;
          return toResult({ hash: firstIn.hash, from: firstIn.from_address, value: firstIn.value, timeStamp: ts }, 'Moralis');
        }
      } catch (e) {
        if (e.code === 'OFFLINE_MODE') throw e;
      }
    }

    // 3. NodeReal (order=asc)
    if (settings.noderealKey && chain.noderealHost) {
      try {
        const res = await callJsonRpc(
          `https://${chain.noderealHost}/v1/${settings.noderealKey}`,
          'nr_getTransactionByAddress',
          [{ category: ['external'], address: addressLower, addressType: 'to', order: 'asc', maxCount: '0x5' }]
        );
        const first = res?.transfers?.[0];
        if (first) {
          return toResult({ hash: first.hash, from: first.from, valueNum: Number(first.value) || 0, timeStamp: first.blockTimeStamp }, 'NodeReal');
        }
      } catch (e) {
        if (e.code === 'OFFLINE_MODE') throw e;
      }
    }

    // 4. Alchemy (order=asc)
    if (settings.alchemyKey && chain.alchemyHost) {
      try {
        const res = await callJsonRpc(
          `https://${chain.alchemyHost}/v2/${settings.alchemyKey}`,
          'alchemy_getAssetTransfers',
          [{ fromBlock: '0x0', toBlock: 'latest', toAddress: addressLower, category: ['external'], withMetadata: true, maxCount: '0x5', order: 'asc' }]
        );
        const first = res?.transfers?.[0];
        if (first) {
          const ts = first.metadata?.blockTimestamp ? Math.floor(Date.parse(first.metadata.blockTimestamp) / 1000) : 0;
          return toResult({ hash: first.hash, from: first.from, valueNum: Number(first.value) || 0, timeStamp: ts }, 'Alchemy');
        }
      } catch (e) {
        if (e.code === 'OFFLINE_MODE') throw e;
      }
    }

    // 5. Blockscout V2 fallback
    if (chain.blockscoutHost) {
      try {
        const resp = await httpGetJson(`https://${chain.blockscoutHost}/api/v2/addresses/${addressLower}/transactions`);
        const items = resp?.items || [];
        const oldest = [...items].reverse().find(t => String(t.to?.hash || '').toLowerCase() === addressLower);
        if (oldest) {
          const ts = oldest.timestamp ? Math.floor(Date.parse(oldest.timestamp) / 1000) : 0;
          return toResult({ hash: oldest.hash, from: oldest.from?.hash, value: oldest.value, timeStamp: ts }, 'Blockscout V2');
        }
      } catch { /* ignore */ }
    }

    throw new Error(`No se pudo consultar el origen del gas en ${chain.name}. Requiere un indexador con historial completo (Etherscan en ETH/L2, o Moralis/NodeReal/Alchemy en BSC).`);
  }

  async function queryBtcWallet(address, opts = {}) {
    const clean = address.trim();
    const limit = Math.min(100, Math.max(5, Number(opts.limit) || 25));
    const hosts = ['https://mempool.space/api', 'https://blockstream.info/api'];
    let lastErr = null;

    for (const base of hosts) {
      try {
        const [info, rawTxs] = await Promise.all([
          httpGetJson(`${base}/address/${encodeURIComponent(clean)}`),
          httpGetJson(`${base}/address/${encodeURIComponent(clean)}/txs`)
        ]);

        const funded = (info.chain_stats?.funded_txo_sum || 0) + (info.mempool_stats?.funded_txo_sum || 0);
        const spent = (info.chain_stats?.spent_txo_sum || 0) + (info.mempool_stats?.spent_txo_sum || 0);
        const balBtc = (funded - spent) / 1e8;
        const addrLower = clean.toLowerCase();
        const txs = [];

        (rawTxs || []).slice(0, limit).forEach(tx => {
          const ts = tx.status?.block_time || Math.floor(Date.now() / 1000);
          const { date, datetime } = tsToParts(ts);
          const inputs = (tx.vin || [])
            .map(v => ({ addr: v.prevout?.scriptpubkey_address || '', val: (v.prevout?.value || 0) / 1e8 }))
            .filter(x => x.addr);
          const outputs = (tx.vout || [])
            .map(v => ({ addr: v.scriptpubkey_address || '', val: (v.value || 0) / 1e8 }))
            .filter(x => x.addr);

          const isInputSelf = inputs.some(i => i.addr.toLowerCase() === addrLower);
          if (isInputSelf) {
            outputs.forEach((o, idx) => {
              if (o.addr.toLowerCase() === addrLower) return; // change back to self
              txs.push({
                id: `btc:${tx.txid}:out:${idx}`,
                hash: tx.txid,
                kind: 'native',
                timestamp: ts,
                date,
                datetime,
                from: clean,
                to: o.addr,
                direction: 'out',
                value: o.val,
                valueText: formatAmountText(o.val, 'BTC'),
                asset: 'BTC',
                tokenName: 'Bitcoin',
                contractAddress: '',
                method: tx.status?.confirmed ? 'Confirmada' : 'Mempool',
                isError: false,
                blockNumber: String(tx.status?.block_height || 'Mempool')
              });
            });
          } else {
            const receivedSum = outputs
              .filter(o => o.addr.toLowerCase() === addrLower)
              .reduce((acc, o) => acc + o.val, 0);
            const sender = inputs[0]?.addr || 'Coinbase / Desconocido';
            txs.push({
              id: `btc:${tx.txid}:in`,
              hash: tx.txid,
              kind: 'native',
              timestamp: ts,
              date,
              datetime,
              from: sender,
              to: clean,
              direction: 'in',
              value: receivedSum,
              valueText: formatAmountText(receivedSum, 'BTC'),
              asset: 'BTC',
              tokenName: 'Bitcoin',
              contractAddress: '',
              method: tx.status?.confirmed ? 'Confirmada' : 'Mempool',
              isError: false,
              blockNumber: String(tx.status?.block_height || 'Mempool')
            });
          }
        });

        return {
          network: 'btc',
          address: clean,
          balanceWei: String(funded - spent),
          balanceFormatted: formatAmountText(balBtc, 'BTC'),
          isContract: false,
          contractName: '',
          entityTag: '',
          providerUsed: base.includes('mempool') ? 'Mempool.space (sin key)' : 'Blockstream.info (sin key)',
          txs
        };
      } catch (err) {
        if (err.code === 'OFFLINE_MODE') throw err;
        lastErr = err;
      }
    }
    throw lastErr || new Error('No se pudo consultar Bitcoin');
  }

  async function queryWallet(address, networkId = 'eth', opts = {}) {
    const chain = CHAINS[networkId] || CHAINS.eth;
    if (chain.family === 'btc') {
      const res = await queryBtcWallet(address, opts);
      return await enrichWalletResult(res, { fetchPrices: true });
    }
    const res = await queryEvmWallet(address, networkId, opts);
    if (!res.holdings || res.holdings.length === 0) {
      res.holdings = await fetchTokenHoldings(res.address, chain, res.txs).catch(() => []);
    }
    return await enrichWalletResult(res, { fetchPrices: true });
  }

  async function queryTransaction(txHash, networkId = 'eth') {
    const chain = CHAINS[networkId] || CHAINS.eth;
    const clean = txHash.trim();

    if (chain.family === 'btc') {
      const tx = await httpGetJson(`https://mempool.space/api/tx/${encodeURIComponent(clean)}`);
      const ts = tx.status?.block_time || 0;
      const { date, datetime } = tsToParts(ts);
      const inputs = (tx.vin || []).map(v => ({
        address: v.prevout?.scriptpubkey_address || 'Coinbase',
        value: (v.prevout?.value || 0) / 1e8
      }));
      const outputs = (tx.vout || []).map(v => ({
        address: v.scriptpubkey_address || 'OP_RETURN',
        value: (v.value || 0) / 1e8
      }));
      const totalOut = outputs.reduce((a, b) => a + b.value, 0);
      return {
        network: 'btc',
        hash: tx.txid,
        from: inputs[0]?.address || '',
        to: outputs[0]?.address || '',
        value: totalOut,
        valueText: formatAmountText(totalOut, 'BTC'),
        asset: 'BTC',
        date,
        datetime,
        status: tx.status?.confirmed ? 'Confirmada' : 'En Mempool',
        method: `Fee: ${tx.fee || 0} sats`,
        inputs,
        outputs,
        tokenTransfers: [],
        providerUsed: 'Mempool.space'
      };
    }

    if (!/^0x[a-fA-F0-9]{64}$/.test(clean)) {
      throw new Error('Hash de transacción EVM inválido (debe empezar por 0x y tener 66 caracteres).');
    }

    const settings = loadSettings();
    const keyForChain = chain.id === 'bsc'
      ? (settings.etherscanKey || settings.bscscanKey)
      : settings.etherscanKey;

    const providers = [];
    if (keyForChain) providers.push({ provider: 'etherscan_v2', key: keyForChain, label: 'Etherscan V2' });
    if (chain.routescanSupported) providers.push({ provider: 'routescan', key: '', label: 'Routescan' });

    for (const p of providers) {
      try {
        const tx = await callEtherscanStyle(p.provider, chain, {
          module: 'proxy',
          action: 'eth_getTransactionByHash',
          txhash: clean
        }, p.key);
        if (!tx) continue;

        const receipt = await callEtherscanStyle(p.provider, chain, {
          module: 'proxy',
          action: 'eth_getTransactionReceipt',
          txhash: clean
        }, p.key).catch(() => null);

        let ts = 0;
        if (tx.blockNumber) {
          const blk = await callEtherscanStyle(p.provider, chain, {
            module: 'proxy',
            action: 'eth_getBlockByNumber',
            tag: tx.blockNumber,
            boolean: 'false'
          }, p.key).catch(() => null);
          if (blk?.timestamp) ts = parseInt(blk.timestamp, 16);
        }

        const { date, datetime } = tsToParts(ts);
        const valNum = tx.value ? formatUnits(BigInt(tx.value).toString(), chain.decimals) : 0;
        const tokenTransfers = [];
        (receipt?.logs || []).forEach(lg => {
          if (lg.topics?.[0]?.toLowerCase() === ERC20_TRANSFER_TOPIC && lg.topics.length >= 3) {
            const from = '0x' + lg.topics[1].slice(-40).toLowerCase();
            const to = '0x' + lg.topics[2].slice(-40).toLowerCase();
            const rawAmount = lg.data && lg.data !== '0x' ? BigInt(lg.data).toString() : '0';
            tokenTransfers.push({
              contract: String(lg.address || '').toLowerCase(),
              from,
              to,
              rawAmount
            });
          }
        });

        return {
          network: chain.id,
          hash: clean,
          from: String(tx.from || '').toLowerCase(),
          to: String(tx.to || '').toLowerCase(),
          value: valNum,
          valueText: formatAmountText(valNum, chain.symbol),
          asset: chain.symbol,
          date,
          datetime,
          status: receipt ? (receipt.status === '0x1' ? 'Exitosa' : 'Revertida / Fallida') : 'Pendiente',
          method: tx.input && tx.input.length >= 10 ? tx.input.slice(0, 10) : 'Transferencia',
          tokenTransfers,
          providerUsed: p.label
        };
      } catch (err) {
        if (err.code === 'OFFLINE_MODE') throw err;
      }
    }

    // Fallback to Blockscout v2 transaction endpoint if available
    if (chain.blockscoutHost) {
      try {
        const btx = await httpGetJson(`https://${chain.blockscoutHost}/api/v2/transactions/${clean}`);
        const ts = btx.timestamp ? Math.floor(Date.parse(btx.timestamp) / 1000) : 0;
        const { date, datetime } = tsToParts(ts);
        const valNum = formatUnits(btx.value || '0', chain.decimals);
        return {
          network: chain.id,
          hash: clean,
          from: String(btx.from?.hash || '').toLowerCase(),
          to: String(btx.to?.hash || btx.created_contract?.hash || '').toLowerCase(),
          value: valNum,
          valueText: formatAmountText(valNum, chain.symbol),
          asset: chain.symbol,
          date,
          datetime,
          status: btx.status === 'ok' ? 'Exitosa' : (btx.status || ''),
          method: btx.method || '',
          tokenTransfers: (btx.token_transfers || []).map(tt => ({
            contract: String(tt.token?.address || '').toLowerCase(),
            symbol: tt.token?.symbol || 'TOKEN',
            from: String(tt.from?.hash || '').toLowerCase(),
            to: String(tt.to?.hash || '').toLowerCase(),
            valueText: formatAmountText(formatUnits(tt.total?.value || '0', Number(tt.token?.decimals ?? 18)), tt.token?.symbol || 'TOKEN')
          })),
          providerUsed: `Blockscout (${chain.blockscoutHost})`
        };
      } catch (err) {
        if (err.code === 'OFFLINE_MODE') throw err;
      }
    }

    // Keyless Public JSON-RPC fallback for any EVM TX Hash (including BSC!)
    for (const rpcUrl of (chain.rpcUrls || [])) {
      try {
        const tx = await callJsonRpc(rpcUrl, 'eth_getTransactionByHash', [clean]);
        if (!tx) continue;
        const receipt = await callJsonRpc(rpcUrl, 'eth_getTransactionReceipt', [clean]).catch(() => null);
        let ts = 0;
        if (tx.blockNumber) {
          const blk = await callJsonRpc(rpcUrl, 'eth_getBlockByNumber', [tx.blockNumber, false]).catch(() => null);
          if (blk?.timestamp) ts = parseInt(blk.timestamp, 16);
        }
        const { date, datetime } = tsToParts(ts);
        const valNum = tx.value ? formatUnits(BigInt(tx.value).toString(), chain.decimals) : 0;
        const tokenTransfers = [];
        (receipt?.logs || []).forEach(lg => {
          if (lg.topics?.[0]?.toLowerCase() === ERC20_TRANSFER_TOPIC && lg.topics.length >= 3) {
            const from = '0x' + lg.topics[1].slice(-40).toLowerCase();
            const to = '0x' + lg.topics[2].slice(-40).toLowerCase();
            const rawAmount = lg.data && lg.data !== '0x' ? BigInt(lg.data).toString() : '0';
            tokenTransfers.push({
              contract: String(lg.address || '').toLowerCase(),
              from,
              to,
              rawAmount
            });
          }
        });
        return {
          network: chain.id,
          hash: clean,
          from: String(tx.from || '').toLowerCase(),
          to: String(tx.to || '').toLowerCase(),
          value: valNum,
          valueText: formatAmountText(valNum, chain.symbol),
          asset: chain.symbol,
          date,
          datetime,
          status: receipt ? (receipt.status === '0x1' ? 'Exitosa' : 'Revertida / Fallida') : 'Pendiente',
          method: tx.input && tx.input.length >= 10 ? tx.input.slice(0, 10) : 'Transferencia',
          tokenTransfers,
          providerUsed: `JSON-RPC Público (${new URL(rpcUrl).hostname})`
        };
      } catch (err) {
        if (err.code === 'OFFLINE_MODE') throw err;
      }
    }

    throw new Error(`No se encontró la transacción ${clean} en ${chain.name}.`);
  }

  function analyzeWalletTxs(address, txs) {
    const addrLower = String(address || '').trim().toLowerCase();
    const cpMap = new Map();
    const totalsByAsset = new Map();
    const hourlyHistogram = new Array(24).fill(0);
    const detectedEntitiesMap = new Map();
    let minTs = Infinity;
    let maxTs = 0;
    let errorCount = 0;
    let spamCount = 0;
    let totalUsdMoved = 0;

    (txs || []).forEach(tx => {
      if (tx.timestamp) {
        if (tx.timestamp < minTs) minTs = tx.timestamp;
        if (tx.timestamp > maxTs) maxTs = tx.timestamp;
        const hr = new Date(tx.timestamp * 1000).getUTCHours();
        hourlyHistogram[hr]++;
      }
      if (tx.isError) errorCount++;
      if (tx.isSpam) {
        spamCount++;
        return;
      }

      const usd = Number(tx.usdValue) || 0;
      totalUsdMoved += usd;

      const asset = tx.asset || 'TOKEN';
      if (!totalsByAsset.has(asset)) totalsByAsset.set(asset, { in: 0, out: 0, inUsd: 0, outUsd: 0, count: 0 });
      const tot = totalsByAsset.get(asset);
      tot.count++;
      if (tx.direction === 'in') {
        tot.in += tx.value || 0;
        tot.inUsd += usd;
      } else if (tx.direction === 'out') {
        tot.out += tx.value || 0;
        tot.outUsd += usd;
      }

      const cpAddr = tx.direction === 'out' ? tx.to : tx.from;
      if (!cpAddr || cpAddr === addrLower) return;

      const ent = tx.counterpartyEntity || identifyEntity(cpAddr);
      if (ent && !detectedEntitiesMap.has(cpAddr)) {
        detectedEntitiesMap.set(cpAddr, { address: cpAddr, ...ent });
      }

      if (!cpMap.has(cpAddr)) {
        cpMap.set(cpAddr, {
          address: cpAddr,
          entity: ent || null,
          inCount: 0,
          outCount: 0,
          txCount: 0,
          inByAsset: {},
          outByAsset: {},
          totalAbsVolume: 0,
          totalUsdVolume: 0,
          inUsd: 0,
          outUsd: 0,
          firstDate: tx.date || '',
          lastDate: tx.date || '',
          methods: new Set(),
          txs: []
        });
      }
      const cp = cpMap.get(cpAddr);
      cp.txCount++;
      cp.txs.push(tx);
      if (tx.method) cp.methods.add(tx.method);
      if (tx.date) {
        if (!cp.firstDate || tx.date < cp.firstDate) cp.firstDate = tx.date;
        if (!cp.lastDate || tx.date > cp.lastDate) cp.lastDate = tx.date;
      }
      const val = Number(tx.value) || 0;
      cp.totalAbsVolume += val;
      cp.totalUsdVolume += usd;
      if (tx.direction === 'in') {
        cp.inCount++;
        cp.inUsd += usd;
        cp.inByAsset[asset] = (cp.inByAsset[asset] || 0) + val;
      } else {
        cp.outCount++;
        cp.outUsd += usd;
        cp.outByAsset[asset] = (cp.outByAsset[asset] || 0) + val;
      }
    });

    const counterparties = [...cpMap.values()].map(cp => ({
      ...cp,
      bidirectional: cp.inCount > 0 && cp.outCount > 0,
      methods: [...cp.methods]
    })).sort((a, b) => (b.totalUsdVolume - a.totalUsdVolume) || (b.txCount - a.txCount) || (b.totalAbsVolume - a.totalAbsVolume));

    const largestTxs = [...(txs || [])]
      .filter(t => !t.isSpam)
      .sort((a, b) => ((b.usdValue || 0) - (a.usdValue || 0)) || ((b.value || 0) - (a.value || 0)))
      .slice(0, 10);

    let peakHour = 0;
    let peakCount = 0;
    hourlyHistogram.forEach((c, h) => { if (c > peakCount) { peakCount = c; peakHour = h; } });
    const peakUtcWindow = peakCount > 0
      ? `${String(peakHour).padStart(2, '0')}:00–${String((peakHour + 3) % 24).padStart(2, '0')}:59 UTC`
      : '';

    const detectedEntities = [...detectedEntitiesMap.values()];
    const hints = [];
    const exchanges = detectedEntities.filter(e => e.category === 'exchange');
    const mixers = detectedEntities.filter(e => e.category === 'mixer');
    const bridges = detectedEntities.filter(e => e.category === 'bridge');
    if (mixers.length > 0) hints.push(`ALERTA: Interacción con mixer(s): ${mixers.map(m => m.name).join(', ')}.`);
    if (exchanges.length > 0) hints.push(`Exchanges detectados (posible punto KYC): ${exchanges.map(e => e.name).join(', ')}.`);
    if (bridges.length > 0) hints.push(`Puentes cross-chain detectados: ${bridges.map(b => b.name).join(', ')}.`);
    const biCount = counterparties.filter(c => c.bidirectional).length;
    if (biCount > 0) hints.push(`${biCount} contraparte(s) con flujo bidireccional (envío y recepción mutua).`);
    if (largestTxs[0] && (largestTxs[0].usdValue || 0) > 0) {
      hints.push(`Mayor movimiento: ${largestTxs[0].valueText} (${formatUsd(largestTxs[0].usdValue)}) el ${largestTxs[0].date || '—'}.`);
    }
    if (spamCount > 0) hints.push(`${spamCount} posible(s) TX(s) spam / address poisoning filtrables.`);
    if (errorCount > 0) hints.push(`${errorCount} transacción(es) revertida(s)/fallida(s).`);

    return {
      firstSeen: Number.isFinite(minTs) ? tsToParts(minTs).date : '',
      lastSeen: maxTs ? tsToParts(maxTs).date : '',
      totalUsdMoved,
      totalsByAsset: [...totalsByAsset.entries()].map(([asset, v]) => ({ asset, ...v })),
      counterparties,
      largestTxs,
      hourlyHistogram,
      peakUtcWindow,
      detectedEntities,
      spamCount,
      hints
    };
  }

  function findExistingWalletNode(store, address, excludeId = null) {
    const clean = String(address || '').trim().toLowerCase();
    if (!clean) return null;
    return store.graph.nodes.find(n => {
      if (n.id === excludeId) return false;
      const lbl = String(n.label || '').trim().toLowerCase();
      const cdAddr = String(n.cryptoData?.address || '').trim().toLowerCase();
      return lbl === clean || cdAddr === clean;
    }) || null;
  }

  function materializeTraceToGraph(store, sourceNode, selectedTxs, options = {}) {
    if (!sourceNode || !Array.isArray(selectedTxs) || selectedTxs.length === 0) {
      return { nodesCreated: 0, edgesCreated: 0 };
    }
    const mode = options.mode || 'direct'; // 'direct' | 'tx_nodes'
    const aggregate = options.aggregate !== false;
    const networkId = options.network || sourceNode.cryptoData?.network || 'eth';
    const chain = CHAINS[networkId] || CHAINS.eth;
    const srcAddr = getNodeAddress(sourceNode).toLowerCase();

    let nodesCreated = 0;
    let edgesCreated = 0;

    const getEntityNodeColor = (ent) => {
      if (!ent) return chain.color;
      if (ent.category === 'exchange') return '#10b981';
      if (ent.category === 'mixer') return '#ef4444';
      if (ent.category === 'bridge' || ent.category === 'dex') return '#38bdf8';
      return chain.color;
    };

    const getOrCreateWallet = (addr, idx, total) => {
      let existing = findExistingWalletNode(store, addr, sourceNode.id);
      if (existing) return existing;
      const ent = identifyEntity(addr);
      const angle = (idx / Math.max(1, total)) * Math.PI * 2;
      const ring = 230 + Math.floor(idx / 12) * 115;
      const n = store.addNode({
        type: 'crypto_wallet',
        label: addr,
        subtitle: ent ? `${chain.shortName} · ${ent.name}` : `${chain.shortName} Wallet`,
        color: getEntityNodeColor(ent),
        risk: ent?.category === 'mixer' ? 90 : 0,
        x: sourceNode.x + Math.cos(angle) * ring,
        y: sourceNode.y + Math.sin(angle) * ring,
        cryptoData: {
          network: networkId,
          address: addr,
          entityTag: ent ? ent.name : '',
          balance: '',
          nativeUsdValue: 0,
          tokensUsdValue: 0,
          totalPortfolioUsd: 0,
          contractName: '',
          isContract: false,
          txCount: 0,
          firstSeen: '',
          lastSeen: '',
          lastFetchedAt: '',
          providerUsed: '',
          gasFunder: null,
          cachedHoldings: [],
          cachedTxs: []
        }
      });
      nodesCreated++;
      return n;
    };

    if (mode === 'tx_nodes') {
      selectedTxs.forEach((tx, idx) => {
        const angle = (idx / Math.max(1, selectedTxs.length)) * Math.PI * 2;
        const usdPart = tx.usdText ? ` (${tx.usdText})` : '';
        const txNode = store.addNode({
          type: 'transaction',
          shape: 'diamond',
          label: shortHash(tx.hash, 8, 6),
          subtitle: `${tx.valueText}${usdPart} · ${tx.date || ''}`,
          color: tx.direction === 'in' ? '#10b981' : '#f59e0b',
          eventDate: tx.date || '',
          x: sourceNode.x + Math.cos(angle) * 200,
          y: sourceNode.y + Math.sin(angle) * 200,
          notes: `Hash: ${tx.hash}\nRed: ${chain.name}\nFecha: ${tx.datetime}\nDe: ${tx.from}\nPara: ${tx.to}\nMonto: ${tx.valueText}${usdPart}${tx.method ? `\nMétodo: ${tx.method}` : ''}`,
          cryptoData: {
            network: networkId,
            txHash: tx.hash,
            from: tx.from,
            to: tx.to,
            valueText: tx.valueText,
            usdValue: tx.usdValue || 0,
            asset: tx.asset,
            datetime: tx.datetime,
            method: tx.method || ''
          }
        });
        nodesCreated++;

        const cpAddr = tx.direction === 'out' ? tx.to : tx.from;
        let cpNode = null;
        if (cpAddr && cpAddr !== srcAddr) {
          cpNode = findExistingWalletNode(store, cpAddr, sourceNode.id);
          if (!cpNode) {
            const ent = identifyEntity(cpAddr);
            cpNode = store.addNode({
              type: 'crypto_wallet',
              label: cpAddr,
              subtitle: ent ? `${chain.shortName} · ${ent.name}` : `${chain.shortName} Wallet`,
              color: getEntityNodeColor(ent),
              risk: ent?.category === 'mixer' ? 90 : 0,
              x: txNode.x + Math.cos(angle) * 185,
              y: txNode.y + Math.sin(angle) * 185,
              cryptoData: {
                network: networkId,
                address: cpAddr,
                entityTag: ent ? ent.name : '',
                balance: '',
                nativeUsdValue: 0,
                tokensUsdValue: 0,
                totalPortfolioUsd: 0,
                contractName: '',
                isContract: false,
                txCount: 0,
                firstSeen: tx.date || '',
                lastSeen: tx.date || '',
                lastFetchedAt: '',
                providerUsed: '',
                gasFunder: null,
                cachedHoldings: [],
                cachedTxs: []
              }
            });
            nodesCreated++;
          }
        }

        if (tx.direction === 'out') {
          store.addEdge(sourceNode.id, txNode.id, {
            label: `Envía ${tx.valueText}${usdPart}`,
            color: '#f59e0b',
            eventDate: tx.date || '',
            width: 2
          });
          edgesCreated++;
          if (cpNode) {
            store.addEdge(txNode.id, cpNode.id, {
              label: `Recibe ${tx.valueText}${usdPart}`,
              color: '#f59e0b',
              eventDate: tx.date || '',
              width: 2
            });
            edgesCreated++;
          }
        } else {
          if (cpNode) {
            store.addEdge(cpNode.id, txNode.id, {
              label: `Envía ${tx.valueText}${usdPart}`,
              color: '#10b981',
              eventDate: tx.date || '',
              width: 2
            });
            edgesCreated++;
          }
          store.addEdge(txNode.id, sourceNode.id, {
            label: `Recibe ${tx.valueText}${usdPart}`,
            color: '#10b981',
            eventDate: tx.date || '',
            width: 2
          });
          edgesCreated++;
        }
      });
      return { nodesCreated, edgesCreated };
    }

    // Direct Wallet -> Wallet mode
    if (aggregate) {
      const grouped = new Map();
      selectedTxs.forEach(tx => {
        const cpAddr = tx.direction === 'out' ? tx.to : tx.from;
        if (!cpAddr || cpAddr === srcAddr) return;
        const key = `${cpAddr}::${tx.direction}::${tx.asset}`;
        if (!grouped.has(key)) {
          grouped.set(key, {
            cpAddr,
            direction: tx.direction,
            asset: tx.asset,
            totalVal: 0,
            totalUsd: 0,
            count: 0,
            latestDate: tx.date || '',
            hashes: []
          });
        }
        const g = grouped.get(key);
        g.totalVal += Number(tx.value) || 0;
        g.totalUsd += Number(tx.usdValue) || 0;
        g.count++;
        if (tx.date && tx.date > g.latestDate) g.latestDate = tx.date;
        if (g.hashes.length < 15) {
          g.hashes.push(`${tx.datetime || tx.date} · ${tx.valueText}${tx.usdText ? ` (${tx.usdText})` : ''} · ${tx.hash}`);
        }
      });

      const entries = [...grouped.values()];
      const uniqueAddrs = [...new Set(entries.map(e => e.cpAddr))];
      const addrNodeMap = new Map();
      uniqueAddrs.forEach((addr, idx) => {
        addrNodeMap.set(addr, getOrCreateWallet(addr, idx, uniqueAddrs.length));
      });

      entries.forEach(g => {
        const cpNode = addrNodeMap.get(g.cpAddr);
        if (!cpNode) return;
        const fromId = g.direction === 'out' ? sourceNode.id : cpNode.id;
        const toId = g.direction === 'out' ? cpNode.id : sourceNode.id;
        const amtLabel = formatAmountText(g.totalVal, g.asset);
        const usdPart = g.totalUsd > 0 ? ` (~${formatUsd(g.totalUsd)})` : '';
        const edgeLabel = g.count > 1 ? `${amtLabel}${usdPart} · ${g.count} TXs` : `${amtLabel}${usdPart}`;
        const scaleRef = g.totalUsd > 0 ? Math.log10(1 + g.totalUsd) * 0.9 : Math.log10(1 + g.count) * 2;
        const width = Math.min(5.5, Math.max(1.5, 1.4 + scaleRef));
        store.addEdge(fromId, toId, {
          label: edgeLabel,
          color: g.direction === 'out' ? '#f59e0b' : '#10b981',
          width: Number(width.toFixed(1)),
          eventDate: g.latestDate,
          notes: `Red: ${chain.name}\nTotal: ${amtLabel}${usdPart} en ${g.count} TX(s)\n\nTransacciones:\n${g.hashes.join('\n')}`
        });
        edgesCreated++;
      });
    } else {
      const uniqueAddrs = [...new Set(selectedTxs.map(tx => (tx.direction === 'out' ? tx.to : tx.from)).filter(a => a && a !== srcAddr))];
      const addrNodeMap = new Map();
      uniqueAddrs.forEach((addr, idx) => {
        addrNodeMap.set(addr, getOrCreateWallet(addr, idx, uniqueAddrs.length));
      });

      selectedTxs.forEach(tx => {
        const cpAddr = tx.direction === 'out' ? tx.to : tx.from;
        const cpNode = addrNodeMap.get(cpAddr);
        if (!cpNode) return;
        const fromId = tx.direction === 'out' ? sourceNode.id : cpNode.id;
        const toId = tx.direction === 'out' ? cpNode.id : sourceNode.id;
        const usdPart = tx.usdText ? ` (${tx.usdText})` : '';
        store.addEdge(fromId, toId, {
          label: `${tx.valueText}${usdPart}${tx.date ? ` · ${tx.date}` : ''}`,
          color: tx.direction === 'out' ? '#f59e0b' : '#10b981',
          width: 2,
          eventDate: tx.date || '',
          notes: `Hash: ${tx.hash}\nFecha: ${tx.datetime}\nTipo: ${tx.kind}${tx.method ? `\nMétodo: ${tx.method}` : ''}`
        });
        edgesCreated++;
      });
    }

    return { nodesCreated, edgesCreated };
  }

  window.Grafos.Crypto = {
    CHAINS,
    loadSettings,
    saveSettings,
    detectProxy,
    detectCryptoString,
    identifyEntity,
    decodeMethodLabel,
    isLikelySpamTx,
    formatUnits,
    formatAmountText,
    formatUsd,
    shortHash,
    ensureCryptoData,
    getNodeAddress,
    getSearchableCryptoText,
    getExternalLinks,
    queryWallet,
    queryTransaction,
    fetchTokenHoldings,
    enrichWalletResult,
    findGasFunder,
    parseExplorerCsvToWalletResult,
    analyzeWalletTxs,
    findExistingWalletNode,
    materializeTraceToGraph
  };
})();
