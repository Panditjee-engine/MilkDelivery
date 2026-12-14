const {test,expect} = require('@playwright/test');
test.beforeEach(async ({context}) => {
  // Deny every external request, including images/fonts and accidentally hardcoded APIs.
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === 'http://127.0.0.1:4179' && !url.pathname.startsWith('/api/')) return route.continue();
    return route.abort('blockedbyclient');
  });
});
async function fill(page) {
  await page.getByPlaceholder('admin@gausatva.com or +91 9999999999').fill('qa@example.invalid');
  await page.getByPlaceholder('Enter your password').fill('synthetic-password');
}
test('unauthenticated direct route returns to login', async ({page}) => {
  await page.goto('customer-management');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('button',{name:'Sign In',exact:true})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test('invalid credentials remain visible, no session is persisted',async ({page})=>{
  await page.route('**/api/auth/login',route=>route.fulfill({status:401,json:{detail:'Invalid credentials'}}));
  await page.goto('login'); await fill(page);
  await page.getByRole('button',{name:'Sign In',exact:true}).click();
  await expect(page.getByText('Invalid credentials',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('token'))).toBeNull();
});
test('network failure restores submit and permits retry',async ({page})=>{
  let calls=0;
  await page.route('**/api/auth/login',route=>{
    calls++;
    return calls===1 ? route.abort('failed') : route.fulfill({status:401,json:{detail:'Retry reached server'}});
  });
  await page.goto('login'); await fill(page);
  const submit=page.getByRole('button',{name:'Sign In',exact:true});
  await submit.click(); await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page.getByText('Invalid credentials',{exact:true})).toBeVisible();
  expect(calls).toBe(2);
});
for (const role of ['farm_manager','hfc']) {
  test(`${role} cannot open an ungranted customer page`,async ({page,context})=>{
    await context.addInitScript(role=>{
      localStorage.setItem('token','synthetic-not-a-real-jwt');
      localStorage.setItem('user',JSON.stringify({id:'qa-delegate',role,permissions:{},owner_admin_id:'qa-farm'}));
    },role);
    await page.route('**/api/farm-managers/me',route=>route.fulfill({json:{role,permissions:{},owner_admin_id:'qa-farm'}}));
    await page.goto('customer-management');
    await expect(page.getByRole('heading',{name:'Access not granted'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Sign out'})).toBeVisible();
  });
}
test('permission service failure does not reveal protected page',async ({page,context})=>{
  await context.addInitScript(()=>{
    localStorage.setItem('token','synthetic-not-a-real-jwt');
    localStorage.setItem('user',JSON.stringify({id:'qa-delegate',role:'farm_manager',permissions:{}}));
  });
  await page.route('**/api/farm-managers/me',route=>route.fulfill({status:503,json:{detail:'Synthetic outage'}}));
  await page.goto('customer-management');
  await expect(page.getByRole('heading',{name:'Unable to verify access'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Retry',exact:true})).toBeVisible();
});
