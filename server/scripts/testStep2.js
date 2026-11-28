const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL    = 'http://127.0.0.1:5173';
const BACK_LABEL_IMAGE = 'C:/Users/HP/.gemini/antigravity/brain/b3fe9cc3-2d8a-434a-97b0-822141eb48ed/.user_uploaded/media_1795165944546_9aa1fbc0.jpg';

const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1280,900']
  });
  const page = await browser.newPage();

  page.on('console', msg => console.log('BROWSER LOG:', msg.type(), msg.text()));

  await page.goto(`${BASE_URL}/analyze`, { waitUntil: 'networkidle2' });

  // Clear existing if any
  await page.evaluate(() => {
    const rm = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Remove'));
    if (rm) rm.click();
  });
  await sleep(500);

  const fileInput = await page.$('input[type="file"]');
  await fileInput.uploadFile(BACK_LABEL_IMAGE);
  await page.evaluate(() => {
    document.querySelector('input[type="file"]').dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(1500);

  const btn = await page.$('button.btn-primary');
  await btn.click();
  console.log('Clicked Analyze Product');

  await sleep(2000);
  console.log('URL:', page.url());

  // Wait for Quality Check
  await page.waitForFunction(() => document.body.innerText.includes('Extract Text'), { timeout: 20000 });
  console.log('Quality Check Passed! Clicking Extract Text...');

  await page.evaluate(() => {
    const eb = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Extract Text'));
    if (eb) eb.click();
  });

  // Poll page state every 5 seconds
  for (let i = 0; i < 20; i++) {
    await sleep(5000);
    const text = await page.evaluate(() => document.body.innerText);
    const hasProceed = text.includes('Proceed to Full AI Analysis');
    const hasExtracting = text.includes('Extracting text');
    console.log(`[${(i+1)*5}s] hasProceed: ${hasProceed}, hasExtracting: ${hasExtracting}, snippet: ${text.slice(0, 150).replace(/\n/g, ' ')}`);
    if (hasProceed) {
      console.log('✅ OCR & EXTRACTION COMPLETED SUCCESSFULLY IN BROWSER!');
      break;
    }
  }

  await browser.close();
})();
