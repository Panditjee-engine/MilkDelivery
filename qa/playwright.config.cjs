const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './browser', workers: 1, retries: 0, timeout: 30000,
  reporter: [['list'], ['junit', {outputFile:'results/browser.xml'}]],
  outputDir: 'results/browser-artifacts',
  use: {baseURL:'http://127.0.0.1:4179/admin-dashboard/', serviceWorkers:'block',
    trace:'retain-on-failure', screenshot:'only-on-failure'},
  projects: [
    {name:'desktop',use:{viewport:{width:1440,height:900}}},
    {name:'mobile-web',use:{viewport:{width:390,height:844}}},
  ],
  webServer: {command:'node serve-web.mjs',url:'http://127.0.0.1:4179/admin-dashboard/login',
    reuseExistingServer:false,timeout:60000},
});
