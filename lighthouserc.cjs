module.exports = {
  ci: {
    collect: {
      startServerCommand:
        'npx wrangler pages dev dist --port 4173 --ip 127.0.0.1',
      startServerReadyPattern: 'Ready on',
      startServerReadyTimeout: 120_000,
      url: [
        'http://127.0.0.1:4173/',
        'http://127.0.0.1:4173/browse',
        'http://127.0.0.1:4173/game/fortnite',
      ],
      numberOfRuns: 3,
      settings: {
        chromeFlags: '--no-sandbox',
        throttlingMethod: 'devtools',
      },
    },
    assert: {
      assertions: {
        'largest-contentful-paint': ['error', { maxNumericValue: 2500 }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1 }],
        'resource-summary:script:size': ['error', { maxNumericValue: 204800 }],
      },
    },
  },
};
