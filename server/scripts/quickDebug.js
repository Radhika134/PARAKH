const puppeteer = require('puppeteer-core');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true
  });
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:5173/analyze');

  const fileInput = await page.$('input[type="file"]');
  await fileInput.uploadFile('C:/Users/HP/.gemini/antigravity/brain/b3fe9cc3-2d8a-434a-97b0-822141eb48ed/.user_uploaded/media_1795165955502_d3c870b0.jpg');

  // Trigger change
  await page.evaluate(() => {
    const el = document.querySelector('input[type="file"]');
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });

  await new Promise(r => setTimeout(r, 1000));
  console.log('Preview image exists:', Boolean(await page.$('img[alt="Product label preview"]')));

  // Look for Analyze button
  const btn = await page.$('button.btn-primary');
  console.log('Button disabled?', await page.evaluate(b => b.disabled, btn));

  await btn.click();
  await new Promise(r => setTimeout(r, 1500));
  console.log('URL after click:', page.url());
  console.log('Text on page:', (await page.evaluate(() => document.body.innerText)).slice(0, 300));

  await browser.close();
})();
