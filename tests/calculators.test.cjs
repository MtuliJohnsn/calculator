const test = require('node:test');
const assert = require('node:assert/strict');
const c = require('../calculators.js');
const close = (actual, expected, tolerance=.01) => assert.ok(Math.abs(actual-expected)<tolerance, actual+" != "+expected);
test('freelance rate deducts expenses before estimated tax',()=>{
  const v=c.freelance({net:60000,expenses:5000,tax:25,hours:30,weeks:48});
  close(v.gross,85000);close(v.hourly,59.02778);assert.equal(v.totalHours,1440);
  assert.throws(()=>c.freelance({net:1,expenses:0,tax:100,hours:10,weeks:52}));
});
test('loan payment handles amortization and zero-rate loans',()=>{
  close(c.loan({principal:20000,rate:6.5,years:5}).monthly,391.322964);
  assert.deepEqual(c.loan({principal:1200,rate:0,years:1}),{monthly:100,total:1200,interest:0});
  assert.throws(()=>c.loan({principal:100,rate:0,years:0}));
  assert.throws(()=>c.loan({principal:100,rate:5,years:1.01}));
});
test('mortgage totals all monthly housing expenses',()=>{
  const v=c.mortgage({price:120000,down:24000,rate:0,years:10,tax:1200,insurance:600,hoa:25,pmi:10});
  assert.equal(v.pi,800);assert.equal(v.monthly,985);
  assert.throws(()=>c.mortgage({price:100,down:101,rate:0,years:1,tax:0,insurance:0,hoa:0,pmi:0}));
});
test('salary uses paid weeks and permits zero hours',()=>{
  assert.equal(c.salary({rate:25,hours:40,weeks:52}).annual,52000);
  assert.equal(c.salary({rate:25,hours:40,weeks:0}).annual,0);
});
test('credit payoff includes partial final payment, and rejects non-amortizing balances',()=>{
  const v=c.credit({balance:5000,apr:21.9,payment:200});
  assert.equal(v.months,34);close(v.interest,1738.014949);
  assert.deepEqual(c.credit({balance:100,apr:0,payment:30}),{months:4,interest:0,total:100});
  assert.deepEqual(c.credit({balance:0,apr:20,payment:100}),{months:0,interest:0,total:0});
  assert.throws(()=>c.credit({balance:5000,apr:24,payment:100}));
  assert.throws(()=>c.credit({balance:15000,apr:0,payment:1}),/100 years/);
});
test('compound growth uses end-of-month contributions and zero/negative rates',()=>{
  close(c.compound({initial:1000,monthly:300,rate:8,years:10}).balance,57103.450789);
  assert.equal(c.compound({initial:1000,monthly:100,rate:0,years:1}).balance,2200);
  assert.ok(c.compound({initial:1000,monthly:0,rate:-5,years:1}).growth<0);
});
test('emergency fund handles reached targets and zero contributions',()=>{
  assert.deepEqual(c.emergency({expenses:2500,months:6,saved:2000,contribution:300}),{target:15000,remaining:13000,months:44});
  assert.equal(c.emergency({expenses:10,months:6,saved:90,contribution:0}).months,0);
  assert.equal(c.emergency({expenses:10,months:6,saved:0,contribution:0}).months,null);
});
test('profit margin and markup distinguish undefined denominators and losses',()=>{
  const v=c.profit({cost:25,price:60});close(v.profit,35);close(v.margin,58.3333);close(v.markup,140);
  assert.equal(c.profit({cost:0,price:10}).markup,null);
  assert.equal(c.profit({cost:10,price:0}).margin,null);
  assert.equal(c.profit({cost:10,price:5}).margin,-100);
});
test('discount then tax, full discount and invalid negative values',()=>{
  close(c.discount({price:120,discount:20,tax:7}).total,102.72);
  assert.equal(c.discount({price:120,discount:100,tax:7}).total,0);
  assert.throws(()=>c.discount({price:120,discount:110,tax:7}));
  assert.throws(()=>c.discount({price:-10,discount:10,tax:0}));
});
test('tip split distributes cents accurately',()=>{
  const v=c.tip({bill:10,tip:15,people:3});assert.equal(v.total,11.5);assert.equal(v.share,3.83);assert.equal(v.extra,1);assert.equal(v.highShare,3.84);
  close(v.share*2+v.highShare,v.total);
  assert.throws(()=>c.tip({bill:10,tip:15,people:0}));
});
test('BMI rejects zero or invalid measurements',()=>{
  close(c.bmi({feet:5,inches:9,weight:165}).bmi,24.36484,.02);
  assert.throws(()=>c.bmi({feet:5,inches:9,weight:0}));
  assert.throws(()=>c.bmi({feet:0,inches:0,weight:165}));
});
test('calendar age handles month end, leap day, DST, future birth and invalid dates',()=>{
  assert.deepEqual(c.age({birth:'2000-01-31',target:'2000-03-01'}),{years:0,months:1,days:1,totalDays:30});
  assert.deepEqual(c.age({birth:'2000-02-29',target:'2001-02-28'}),{years:1,months:0,days:0,totalDays:365});
  assert.equal(c.age({birth:'2024-03-09',target:'2024-03-11'}).totalDays,2);
  assert.throws(()=>c.age({birth:'2024-02-30',target:'2025-01-01'}));
  assert.throws(()=>c.age({birth:'2025-01-01',target:'2024-01-01'}));
});
test('percentage change covers increases, decreases and zero original',()=>{
  assert.equal(c.percentage({original:100,next:125}).change,25);
  assert.equal(c.percentage({original:125,next:100}).change,-20);
  assert.throws(()=>c.percentage({original:0,next:100}));
});
test('break-even rounds up and rejects nonpositive unit contribution',()=>{
  assert.deepEqual(c.breakeven({fixed:101,variable:15,price:40}),{units:5,revenue:200,contribution:25});
  assert.throws(()=>c.breakeven({fixed:100,variable:40,price:40}));
});
test('savings goal handles target, zero contribution and already reached',()=>{
  assert.deepEqual(c.savings({target:5000,saved:500,contribution:250}),{remaining:4500,months:18,progress:10});
  assert.equal(c.savings({target:100,saved:0,contribution:0}).months,null);
  assert.equal(c.savings({target:100,saved:120,contribution:0}).months,0);
});
test('unit price compares common units with ties and invalid quantities',()=>{
  assert.equal(c.unitprice({priceA:4.5,sizeA:12,priceB:6,sizeB:20}).better,'Option B');
  assert.equal(c.unitprice({priceA:5,sizeA:10,priceB:10,sizeB:20}).better,'Same unit price');
  assert.throws(()=>c.unitprice({priceA:4,sizeA:0,priceB:6,sizeB:20}));
});
test('missing, NaN and infinite numeric values are rejected',()=>{
  for (const rate of [undefined,NaN,Infinity,'25']) assert.throws(()=>c.salary({rate,hours:40,weeks:52}));
});

test('salary supports optional overtime and validates combined hours',()=>{
 const v=c.salary({rate:25,hours:40,weeks:52,overtimeHours:5,overtimeMultiplier:1.5});
 assert.equal(v.weekly,1187.5);assert.equal(v.annual,61750);assert.equal(v.overtimeWeekly,187.5);assert.equal(v.overtimeAnnual,9750);
 assert.equal(c.salary({rate:25,hours:40,weeks:52,overtimeHours:0}).annual,52000);
 assert.throws(()=>c.salary({rate:25,hours:168,weeks:52,overtimeHours:1}));
 assert.throws(()=>c.salary({rate:25,hours:40,weeks:52,overtimeHours:5,overtimeMultiplier:0}));
});

test('salary optional effective tax includes overtime and respects paid weeks',()=>{
 const v=c.salary({rate:25,hours:40,weeks:50,overtimeHours:5,taxRate:20});
 assert.equal(v.netWeekly,950);assert.equal(v.netBiweekly,1900);assert.equal(v.netAnnual,47500);assert.equal(v.taxAnnual,11875);
 assert.equal(c.salary({rate:25,hours:40,weeks:52}).netAnnual,52000);
 assert.throws(()=>c.salary({rate:25,hours:40,weeks:52,taxRate:101}));
});

test('auto loan supports net trade-in and zero rate; rejects combined credits above price',()=>{
  assert.deepEqual(c.autoLoan({price:25000,down:3000,trade:2000,apr:0,months:50}),{monthly:400,principal:20000,total:20000,interest:0});
  assert.throws(()=>c.autoLoan({price:100,down:75,trade:30,apr:0,months:12}));
});
test('DTI computes front and back ratios, rejects zero gross income',()=>{
  const v=c.dti({inc:5000,housing:1400,loans:350,other:100});close(v.front,28);close(v.back,37);close(v.debt,1850);
  assert.throws(()=>c.dti({inc:0,housing:10,loans:0,other:0}));
});
test('CD compounds effective APY and rejects fractional months',()=>{
  close(c.cd({dep:10000,apy:4.5,months:12}).balance,10450);
  assert.throws(()=>c.cd({dep:100,apy:5,months:1.5}));
});
test('rent-buy compares escalating annual rent to recurring buying outflow',()=>{
  assert.deepEqual(c.rentBuy({rent:100,rinc:10,mort:150,maint:0,yrs:2}),{rentTotal:2520,buyTotal:3600,difference:1080,lower:"Renting"});
  assert.throws(()=>c.rentBuy({rent:100,rinc:0,mort:100,maint:0,yrs:1.5}));
});
test('inflation models both purchasing power and equivalent cost',()=>{
  const v=c.inflation({amt:100,rate:3,yrs:1});close(v.future,103);close(v.purchasing,100/1.03);
  assert.throws(()=>c.inflation({amt:100,rate:-100,yrs:1}));
});
test('payment fees calculate net and reverse fee, reject 100% rates',()=>{
  const v=c.fees({amt:100,pct:2.9,fix:.3});close(v.net,96.8);close(v.fee,3.2);close(c.fees({amt:v.charge,pct:2.9,fix:.3}).net,100);
  assert.throws(()=>c.fees({amt:100,pct:100,fix:0}));
});
test('ROI handles positive and total loss without dividing by zero',()=>{
  const v=c.roi({inv:2000,ret:2750,yrs:2});close(v.roi,37.5);close(v.profit,750);close(v.annualized,17.26039);
  assert.equal(c.roi({inv:100,ret:0,yrs:3}).annualized,-100);
  assert.throws(()=>c.roi({inv:0,ret:100,yrs:1}));
});
test('commission combines earned commission and base pay',()=>{
  assert.deepEqual(c.commission({sales:15000,rate:8,base:500}),{total:1700,earned:1200,base:500});
  assert.throws(()=>c.commission({sales:15000,rate:-1,base:0}));
});
test('fuel cost validates MPG and calculates total gallons and price',()=>{
  const v=c.fuel({dist:350,mpg:28,price:3.25});close(v.cost,40.625);close(v.gallons,12.5);close(v.costPerMile,3.25/28);
  assert.throws(()=>c.fuel({dist:350,mpg:0,price:3.25}));
});
test('electricity cost uses 30 and 365 day periods',()=>{
  const v=c.electricity({watts:1500,hrs:6,rate:.16});close(v.kwh,9);close(v.monthly,43.2);close(v.yearly,525.6);
  assert.throws(()=>c.electricity({watts:1500,hrs:25,rate:.16}));
});
test('final grade flags impossible and already-achievable scores',()=>{
  const v=c.finalGrade({curr:84,want:90,wt:25});close(v.required,108);assert.match(v.outcome,/Not achievable/);
  assert.equal(c.finalGrade({curr:100,want:20,wt:20}).required,0);
  assert.throws(()=>c.finalGrade({curr:75,want:85,wt:0}));
});
test('TDEE estimates expenditure only and rejects out-of-range age or activity',()=>{
  const v=c.tdee({age:28,wt:175,ht:70,sex:"m",act:"1.55"});
  assert.deepEqual(Object.keys(v),["maintenance"]);assert.equal(v.maintenance,2744);
  assert.throws(()=>c.tdee({age:17,wt:175,ht:70,sex:"m",act:"1.55"}));
  assert.throws(()=>c.tdee({age:28,wt:175,ht:70,sex:"m",act:"0.1"}));
});

test('fuel calculator preserves road trip mode and computes optional driver earnings',()=>{
  const road=c.fuel({dist:100,mpg:25,price:3.5});
  assert.equal(road.driverMode,false);close(road.cost,14);
  const driver=c.fuel({dist:100,mpg:25,price:3.5,earnings:120,otherCosts:10,workHours:5});
  assert.equal(driver.driverMode,true);close(driver.totalCosts,24);close(driver.net,96);close(driver.netPerMile,.96);close(driver.netPerHour,19.2);
  const loss=c.fuel({dist:100,mpg:20,price:4,earnings:0,otherCosts:5});
  assert.equal(loss.driverMode,true);close(loss.net,-25);assert.equal(loss.netPerHour,null);
  const parked=c.fuel({dist:0,mpg:25,price:3.5,earnings:20,workHours:2});
  assert.equal(parked.netPerMile,null);close(parked.netPerHour,10);
  assert.throws(()=>c.fuel({dist:100,mpg:25,price:3.5,earnings:-1}));
  assert.throws(()=>c.fuel({dist:100,mpg:25,price:3.5,earnings:30,otherCosts:-1}));
  assert.throws(()=>c.fuel({dist:100,mpg:25,price:3.5,earnings:30,workHours:-1}));
});

test('paycheck effective rate and deductions',()=>{
  const r=c.paycheck({gross:2000,preTax:100,postTax:50,taxRate:20,periods:"26"});
  close(r.net,1470);close(r.annual,38220);close(r.tax,380);
  assert.throws(()=>c.paycheck({gross:100,preTax:200,postTax:0,taxRate:20,periods:26}));
});
test('rental property cash flow and negative scenario',()=>{
  const r=c.rental({price:225000,invested:55000,rent:1900,vacancy:5,expenses:650,debt:850});
  close(r.cashflow,305);close(r.noi,13860);close(r.annual,3660);close(r.capRate,6.16);close(r.cashReturn,3660/55000*100);
  assert.ok(c.rental({price:225000,invested:55000,rent:100,vacancy:100,expenses:650,debt:850}).cashflow<0);
});
test('retirement calculation with zero return, inflation adjustment',()=>{
  const r=c.retirement({initial:20000,monthly:300,years:25,rate:0,inflation:0,withdrawal:4});
  close(r.balance,110000);close(r.today,110000);close(r.monthlyIncome,110000*.04/12);
  const r2=c.retirement({initial:1000,monthly:0,years:1,rate:0,inflation:10,withdrawal:4});close(r2.today,1000/1.1);
});
test('payoff planner budget, strategy, and zero interest',()=>{
  const v={budget:100,strategy:'avalanche',balance1:1000,apr1:0,min1:0,balance2:0,apr2:0,min2:0,balance3:0,apr3:0,min3:0};
  const r=c.debtPlan(v);assert.equal(r.months,10);close(r.interest,0);close(r.total,1000);
  assert.throws(()=>c.debtPlan({...v,min1:101}));
  const multiple={budget:300,balance1:3000,apr1:20,min1:80,balance2:500,apr2:4,min2:30,balance3:0,apr3:0,min3:0};
  assert.ok(c.debtPlan({...multiple,strategy:'avalanche'}).interest<=c.debtPlan({...multiple,strategy:'snowball'}).interest);
});
const fx = require('../currency-rates.js');
const providerCodes = "AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLF CLP CNH CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP FOK GBP GEL GGP GHS GIP GMD GNF GTQ GYD HKD HNL HRK HTG HUF IDR ILS IMP INR IQD IRR ISK JEP JMD JOD JPY KES KGS KHR KID KMF KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SYP SZL THB TJS TMT TND TOP TRY TTD TVD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XCG XDR XOF XPF YER ZAR ZMW ZWG ZWL".split(" ");
// Synthetic rates for the provider code coverage; not live quotes.
const fixtureRates = {...Object.fromEntries(providerCodes.map((code,i)=>[code,(i+1)/10])),USD:1,EUR:.9,GBP:.8,CAD:1.4,AUD:1.5,INR:83,KES:130,TZS:2500,NGN:1500,ZAR:18,JPY:150,CHF:.88,CNY:7.2,AED:3.67,MXN:20,BRL:5.5,IRR:2000000,KWD:.3};
const fixture = now => ({result:"success",base_code:"USD",rates:fixtureRates,time_last_update_unix:Math.floor(now/1000)-3600,time_next_update_unix:Math.floor(now/1000)+82800});
test('all provider currency pairs and reciprocal rates without fees',()=>{
  const data=fx.validate(fixture(Date.now()));
  assert.deepEqual(fx.availableCodes(data),providerCodes);
  for(const from of providerCodes) for(const to of providerCodes){
    const rate=fx.crossRate(data,from,to);
    close(rate,fixtureRates[to]/fixtureRates[from],1e-9);
    close(rate*fx.crossRate(data,to,from),1,1e-12);
    const v={amount:100,from,to,rate};
    const fmt=new Intl.NumberFormat('en-US',{style:'currency',currency:to});
    const result=c.currency(v);
    assert.equal(result.converted,fmt.format(100*rate));
    assert.equal(result.feeAmount,undefined);
  }
  assert.equal(fx.crossRate(data,'USD','TZS'),2500);
  assert.equal(fx.crossRate(data,'TZS','USD'),.0004);
  assert.equal(fx.crossRate(data,'EUR','KES'),130/.9);
  assert.equal(fx.crossRate(data,'KWD','IRR'),2000000/.3);
  assert.equal(fx.crossRate(data,'IRR','KWD'),.3/2000000);
  assert.equal(fx.currencyName('FOK'),'Faroese Króna');
  assert.notEqual(fx.currencyName('UGX'),'UGX');
  assert.equal(c.currency({amount:100,from:'USD',to:'EUR',rate:.9}).converted,'€90.00');
  assert.equal(c.currency({amount:0,from:'USD',to:'USD',rate:1}).converted,'$0.00');
  assert.throws(()=>c.currency({amount:100,from:'USD',to:'USD',rate:.9}));
  assert.throws(()=>c.currency({amount:100,from:'USD',to:'EUR',rate:0}));
});
test('rejects malformed, missing, expired and non-USD rate tables',()=>{
  const now=Date.now(), valid=fixture(now);
  for(const data of [null,{...valid,result:'error'},{...valid,base_code:'EUR'},{...valid,rates:{...valid.rates,TZS:0}},{...valid,rates:{...valid.rates,KES:'130'}},{...valid,rates:{USD:1}},{...valid,time_next_update_unix:Math.floor(now/1000)-1},{...valid,time_last_update_unix:Math.floor(now/1000)+3600}]){
    assert.throws(()=>fx.validate(data,now));
  }
  const added=fx.validate({...valid,rates:{...valid.rates,ZZZ:2,YYY:0,invalid:2}},now);
  assert.ok(fx.availableCodes(added).includes('ZZZ'));
  assert.ok(!fx.availableCodes(added).includes('YYY'));
  assert.ok(!fx.availableCodes(added).includes('invalid'));
  assert.throws(()=>fx.crossRate(null,'USD','KES'));
  assert.throws(()=>fx.crossRate(valid,'XYZ','USD'));
  assert.equal(fx.crossRate(null,'TZS','TZS'),1);
});
test('fetch only the public USD table; HTTP and API errors are rejected',async()=>{
  const data=fixture(Date.now());
  assert.deepEqual(await fx.fetchRates(async(url,options)=>{
    assert.equal(url,'https://open.er-api.com/v6/latest/USD');
    assert.equal(options.credentials,'omit');
    return {ok:true,json:async()=>data};
  }),fx.validate(data));
  await assert.rejects(fx.fetchRates(async()=>({ok:false,status:429})));
  await assert.rejects(fx.fetchRates(async()=>({ok:true,json:async()=>({result:'error'})})));
  await assert.rejects(fx.fetchRates(async()=>{throw new Error('offline')}));
});
test('credit weighted GPA and empty course validation',()=>{
  const v={credits1:3,grade1:'4',credits2:3,grade2:'3.7',credits3:3,grade3:'3',credits4:0,grade4:'4',credits5:0,grade5:'4',credits6:0,grade6:'4'};
  close(c.gpa(v).gpa,32.1/9);assert.equal(c.gpa(v).credits,9);
  assert.throws(()=>c.gpa({...v,credits1:0,credits2:0,credits3:0}));
});
test('metric fuel and driver profitability',()=>{
  const r=c.fuel({units:'metric',dist:100,mpg:8,price:1.5,earnings:100,otherCosts:8,workHours:4});
  close(r.gallons,8);close(r.cost,12);close(r.costPerMile,.12);close(r.net,80);close(r.netPerMile,.8);close(r.netPerHour,20);
});


// Regression coverage for the production calculator audit.
test('break-even counts exact decimal contribution without an extra unit',()=>{
  assert.deepEqual(c.breakeven({fixed:130,variable:1,price:1.13}),{units:1000,revenue:1130,contribution:.13});
  assert.equal(c.breakeven({fixed:130.01,variable:1,price:1.13}).units,1001);
  assert.throws(()=>c.breakeven({fixed:1e12,variable:0,price:1e-12}),/too large/);
});
test('savings exact deposits do not add a month',()=>{
  assert.equal(c.savings({target:220.24,saved:100,contribution:10.02}).months,12);
  assert.equal(c.savings({target:220.25,saved:100,contribution:10.02}).months,13);
  assert.equal(c.savings({target:.04,saved:.03,contribution:.01}).months,1);
});
test('emergency fund exact decimal expense and deposit counts',()=>{
  assert.deepEqual(c.emergency({expenses:1000.02,months:6,saved:4799.4,contribution:100.06}),{target:6000.12,remaining:1200.72,months:12});
  assert.equal(c.emergency({expenses:1000.02,months:6,saved:4799.39,contribution:100.06}).months,13);
});
test('tip half cents round up and allocations reconcile in cents',()=>{
  const r=c.tip({bill:10.35,tip:10,people:3});
  assert.deepEqual(r,{total:11.39,tip:1.04,share:3.79,extra:2,highShare:3.8});
  for(let bill=1;bill<=1000;bill+=7)for(let pct=1;pct<=100;pct+=3){
    const actual=c.tip({bill:bill/100,tip:pct,people:7});
    const expected=Math.floor((bill*pct+50)/100);
    assert.equal(Math.round(actual.tip*100),expected);
    assert.equal(Math.round(actual.total*100),bill+expected);
    assert.equal(Math.round(actual.share*100)*7+actual.extra,bill+expected);
  }
});
test('discount and tax round step-by-step so displayed cents reconcile',()=>{
  assert.deepEqual(c.discount({price:10.05,discount:10,tax:0}),{total:9.04,saved:1.01,subtotal:9.04,tax:0});
  assert.deepEqual(c.discount({price:9.05,discount:0,tax:10}),{total:9.96,saved:0,subtotal:9.05,tax:.91});
});
test('rent versus buy ties compare exact rounded totals',()=>{
  assert.deepEqual(c.rentBuy({rent:100.01,rinc:0,yrs:10,mort:100.01,maint:0}),{rentTotal:12001.2,buyTotal:12001.2,difference:0,lower:"Equal cash outflow"});
  assert.equal(c.rentBuy({rent:100,rinc:10,yrs:2,mort:105,maint:0}).lower,"Equal cash outflow");
});
test('BMI display precision preserves the classification near thresholds',()=>{
  for(const [boundary,category] of [[18.5,"Underweight"],[25,"Healthy weight range"],[30,"Overweight"]]){
    const weight=(boundary-.02)*69*69/703;
    const v=c.bmi({feet:5,inches:9,weight});
    assert.equal(v.category,category);
    assert.ok(Number(v.bmiDisplay)<boundary,v.bmiDisplay);
  }
  assert.equal(c.bmi({feet:5,inches:9,weight:165}).bmiDisplay,"24.4");
});
test('final grade minimum always rounds up to hundredths',()=>{
  const r=c.finalGrade({curr:90,want:95.002,wt:50});
  assert.equal(r.required,100.01);assert.match(r.outcome,/Not achievable/);
  assert.equal(c.finalGrade({curr:90,want:94.999,wt:50}).required,100);
  assert.equal(c.finalGrade({curr:90,want:45.0001,wt:50}).required,.01);
  assert.equal(c.finalGrade({curr:90,want:45,wt:50}).required,0);
});
test('paycheck rejects unaffordable after-tax deductions and reconciles cents',()=>{
  const input={gross:1000,preTax:100,taxRate:20,postTax:720,periods:"26"};
  assert.equal(c.paycheck(input).net,0);
  assert.throws(()=>c.paycheck({...input,postTax:720.01}),/After-tax deductions/);
  assert.deepEqual(c.paycheck({gross:10.35,preTax:0,taxRate:10,postTax:0,periods:"12"}),{net:9.31,tax:1.04,deductions:0,annual:111.72});
});
test('payment processing fees and net agree; reverse gross is sufficient',()=>{
  assert.deepEqual(c.fees({amt:10.35,pct:10,fix:0}),{net:9.31,fee:1.04,charge:11.5});
  const fee=c.fees({amt:100,pct:2.9,fix:.3});
  assert.ok(c.fees({amt:fee.charge,pct:2.9,fix:.3}).net>=100);
  assert.ok(c.fees({amt:Math.round(fee.charge*100-1)/100,pct:2.9,fix:.3}).net<100);
});
test('zero-interest credit payoff accepts the exact 1200-month boundary',()=>{
  assert.deepEqual(c.credit({balance:2412,apr:0,payment:2.01}),{months:1200,interest:0,total:2412});
  assert.throws(()=>c.credit({balance:2412.01,apr:0,payment:2.01}),/exceeds 100 years/);
});
test('debt planner accepts exact sum of minimum payments',()=>{
  const input={budget:300.08,balance1:1000,apr1:0,min1:100,balance2:1000,apr2:0,min2:200.08,balance3:0,apr3:0,min3:0,strategy:"avalanche"};
  assert.equal(c.debtPlan(input).months,7);
  assert.equal(c.debtPlan({...input,apr1:10}).starting,2000);
  assert.throws(()=>c.debtPlan({...input,budget:300.07}),/cover the entered minimum/);
});
