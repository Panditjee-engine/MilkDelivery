const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('../frontend/node_modules/typescript');
function load(name, mocks = {}) {
  const exports = {};
  const source = fs.readFileSync(path.join(__dirname, '../frontend/src/utils', name + '.ts'), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,
    {exports, Date, require: id => {if (!(id in mocks)) throw Error('Unmocked import: '+id); return mocks[id];}});
  return exports;
}
test('coupon exact expiry and invalid dates fail closed', () => {
  const {couponExpired} = load('couponDisplay');
  const now=Date.parse('2026-12-12T12:00:00Z');
  assert.equal(couponExpired({valid_until:'2026-12-12T12:00:00Z'},now),true);
  assert.equal(couponExpired({valid_until:'2026-12-12T12:00:01Z'},now),false);
  for(const value of ['', 'bad', undefined]) assert.equal(couponExpired({valid_until:value},now),true);
});
test('active coupons sort first without mutating the API response', () => {
  const {sortedCoupons} = load('couponDisplay');
  const rows=[{id:'old',valid_until:'2026-01-01'}, {id:'new',valid_until:'2027-01-01'}];
  assert.equal(sortedCoupons(rows,Date.parse('2026-12-12'))[0].id,'new');
  assert.equal(rows[0].id,'old');
});
test('placeholder name requires profile action, valid name passes', () => {
  let alert, opened=false;
  const api=load('customerName',{'react-native':{Alert:{alert:(...args)=>alert=args}}});
  for(const name of [null,undefined,0,'','  ',' Customer ']) assert.equal(api.hasCustomerName(name),false);
  assert.equal(api.requireCustomerName('Customer',()=>opened=true),false);
  alert[2][1].onPress(); assert.equal(opened,true);
  assert.equal(api.requireCustomerName('Asha',()=>{}),true);
});
test('loyalty label never invents a fixed default percentage', () => {
  const {loyaltyRateLabel}=load('loyaltyLabel');
  assert.equal(loyaltyRateLabel(), '');
  assert.equal(loyaltyRateLabel(0), '');
  assert.equal(loyaltyRateLabel(8), ' (8%)');
  assert.equal(loyaltyRateLabel(12,[{discount_percent:5}]), ' (5%)');
});
test('local task date retains the selected local day', () => {
  const {localTaskDate}=load('localTaskDate');
  assert.equal(localTaskDate(new Date(2026,11,12,0,1)), '2026-12-12');
  assert.equal(localTaskDate(new Date(2026,0,1,23,59)), '2026-01-01');
});
test('subscription display uses explicit status rather than stale active flag', () => {
  const {subscriptionIsActive,subscriptionStatusLabel}=load('subscriptionState');
  assert.equal(subscriptionIsActive({status:'active',is_active:false}),true);
  assert.equal(subscriptionIsActive({status:'cancelled',is_active:true}),false);
  assert.equal(subscriptionIsActive({is_active:true}),true);
  assert.equal(subscriptionStatusLabel({status:'paused'}),'Paused');
  assert.equal(subscriptionStatusLabel({status:'unexpected'}),'Unknown status');
  assert.equal(subscriptionStatusLabel({}),'Unknown status');
});
test('vacation minimum date advances calendar day across month and year boundaries',()=>{
  const {tomorrowDate}=load('localTaskDate');
  assert.equal(tomorrowDate(new Date(2026,11,31,23,59)),'2027-01-01');
  assert.equal(tomorrowDate(new Date(2026,0,31,0,1)),'2026-02-01');
  assert.equal(tomorrowDate(new Date(2028,1,28,12)),'2028-02-29');
});
test('web address chooses default and preserves zero coordinates', async () => {
  const root=process.env.QA_WEB_ROOT;
  assert.ok(root, 'Set QA_WEB_ROOT to the web repository');
  const {pathToFileURL}=require('node:url');
  const {editableCustomerAddress}=await import(pathToFileURL(path.join(root,'src/lib/customerAddress.js')));
  assert.equal(editableCustomerAddress([{line1:'Other'},{is_default:true,line1:'Home',lat:0,lng:0}]).line1,'Home');
  assert.equal(editableCustomerAddress({lat:0}).lat,0);
  assert.equal(editableCustomerAddress(null).line1,'');
  assert.equal(editableCustomerAddress('  Road  ').line1,'Road');
});
