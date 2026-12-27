/* Dependency-free calculation engine. Numeric inputs are validated before use. */
(function (root) {
  "use strict";
  const number = (value, label, min = 0, max = 1e12, integer = false) => {
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
      throw new Error(label + " must be " + (integer ? "a whole number" : "a number") + " from " + min + " to " + max + ".");
    }
    return value;
  };
  const months = (years) => {
    number(years, "Years", 1/12, 100);
    const n = Math.round(years * 12);
    if (Math.abs(years * 12 - n) > 1e-6) throw new Error("Enter a term in whole months (e.g. 1.5 years).");
    return n;
  };
  const positive = (value, label) => number(value, label, 0.01);
  const percent = (value, label, max = 100) => number(value, label, 0, max) / 100;
  const money = value => number(value, "Amount");
  // A decimal value is represented by an integer coefficient and base-10 scale.
  // This avoids binary floating-point artifacts in currency rounding and ceil counts.
  const pow10 = places => 10n ** BigInt(places);
  const decimal = value => {
    const [coefficient, exponent="0"] = String(value).toLowerCase().split("e");
    const [whole, fractions=""] = coefficient.split(".");
    let n = BigInt(whole+fractions), s = fractions.length-Number(exponent);
    if(s<0){n*=pow10(-s);s=0;}
    return {n,s};
  };
  const align = (a,b) => {
    const s=Math.max(a.s,b.s);
    return [a.n*pow10(s-a.s),b.n*pow10(s-b.s),s];
  };
  const add = (a,b) => {const [x,y,s]=align(a,b);return {n:x+y,s};};
  const subtract = (a,b) => {const [x,y,s]=align(a,b);return {n:x-y,s};};
  const multiply = (a,b) => ({n:a.n*b.n,s:a.s+b.s});
  const decimalNumber = a => Number(a.n.toString()+"e-"+a.s);
  const roundRatio = (n,d) => (2n*n+d)/(2n*d); // nonnegative, half-up
  const cents = a => roundRatio(a.n*100n,pow10(a.s));
  const moneyFromCents = n => Number(n.toString()+"e-2");
  const percentageCents = (amount,pct) => {
    const p=decimal(pct);
    return roundRatio(amount*p.n,pow10(p.s)*100n);
  };
  const ceilRatio = (a,b) => {
    if(a.n<=0n)return 0;
    if(b.n<=0n)throw new Error("The divisor must be greater than zero.");
    const n=a.n*pow10(b.s),d=b.n*pow10(a.s),count=(n+d-1n)/d;
    if(count>BigInt(Number.MAX_SAFE_INTEGER))throw new Error("The required count is too large. Check the entered values.");
    return Number(count);
  };
  const bmiRange = value => value<18.5?"Underweight":value<25?"Healthy weight range":value<30?"Overweight":"Obesity";
  const bmiText = value => {
    const category=bmiRange(value);
    for(let digits=1;digits<=8;digits++){
      const shown=value.toFixed(digits);
      if(bmiRange(Number(shown))===category)return shown;
    }
    return String(value);
  };
  const payment = (principal, rate, n) => rate === 0 ? principal/n : principal * rate / -Math.expm1(-n * Math.log1p(rate));
  const date = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Choose a valid calendar date.");
    const d = new Date(value + "T00:00:00Z");
    if (!Number.isFinite(+d) || d.toISOString().slice(0,10) !== value || value < "0001-01-01") throw new Error("Choose a valid calendar date.");
    return d;
  };
  const addMonths = (d, n) => {
    const out = new Date(+d);
    const day = d.getUTCDate();
    out.setUTCDate(1);
    out.setUTCMonth(out.getUTCMonth() + n + 1);
    out.setUTCDate(0);
    out.setUTCDate(Math.min(day, out.getUTCDate()));
    return out;
  };
  const tools = {
    paycheck(v) {
      const gross=money(v.gross), pre=money(v.preTax), post=money(v.postTax);
      if(pre>gross) throw new Error("Pre-tax deductions cannot exceed gross pay.");
      const rate=number(v.taxRate,"Estimated combined tax rate",0,100);
      const grossCents=cents(decimal(gross)),preCents=cents(decimal(pre)),postCents=cents(decimal(post));
      const taxCents=percentageCents(grossCents-preCents,rate);
      const netCents=grossCents-preCents-taxCents-postCents;
      if(netCents<0n)throw new Error("After-tax deductions cannot exceed pay remaining after pre-tax deductions and estimated taxes.");
      const periods=number(Number(v.periods),"Pay periods per year",1,366,true);
      return {net:moneyFromCents(netCents),tax:moneyFromCents(taxCents),deductions:moneyFromCents(preCents+postCents),annual:moneyFromCents(netCents*BigInt(periods))};
    },
    rental(v) {
      const price=positive(v.price,"Property price"), upfront=positive(v.invested,"Initial cash invested");
      const rent=money(v.rent)*(1-percent(v.vacancy,"Vacancy allowance"));
      const expenses=money(v.expenses), debt=money(v.debt), noi=(rent-expenses)*12, annual=noi-debt*12;
      return {cashflow:annual/12,annual,noi,capRate:noi/price*100,cashReturn:annual/upfront*100};
    },
    retirement(v) {
      const initial=money(v.initial), contribution=money(v.monthly);
      const years=number(v.years,"Years until retirement",1,80,true), rate=number(v.rate,"Annual return",-99,100)/1200;
      const inflation=percent(v.inflation,"Inflation"), withdrawal=percent(v.withdrawal,"Withdrawal rate");
      let balance=initial;
      for(let i=0;i<years*12;i++) balance=balance*(1+rate)+contribution;
      const today=balance/Math.pow(1+inflation,years);
      return {balance,today,contributed:initial+contribution*years*12,monthlyIncome:balance*withdrawal/12,todayIncome:today*withdrawal/12};
    },
    debtPlan(v) {
      const budget=positive(v.budget,"Monthly payment budget");
      const debts=[1,2,3].map(i=>({balance:money(v["balance"+i]),rate:percent(v["apr"+i],"APR")/12,min:money(v["min"+i]),id:i})).filter(d=>d.balance>0);
      if (!["avalanche","snowball"].includes(v.strategy)) throw new Error("Select a payoff strategy.");
      const startingExact=debts.reduce((a,d)=>add(a,decimal(d.balance)),decimal(0));
      const starting=decimalNumber(startingExact);
      const minimums=debts.reduce((a,d)=>add(a,decimal(d.min)),decimal(0));
      if(subtract(minimums,decimal(budget)).n>0n) throw new Error("Monthly budget must cover the entered minimum payments.");
      if(debts.every(d=>d.rate===0)){
        const months=ceilRatio(startingExact,decimal(budget));
        if(months>1200)throw new Error("Payoff exceeds 100 years. Increase the budget or review the rates.");
        return {months,interest:0,total:starting,starting};
      }
      let interest=0, total=0, count=0;
      while(debts.some(d=>d.balance>1e-8) && count<1200){
        let remaining=budget;
        for(const d of debts){const charge=d.balance*d.rate;d.balance+=charge;interest+=charge;const paid=Math.min(d.balance,d.min);d.balance-=paid;remaining-=paid;total+=paid;}
        const order=debts.filter(d=>d.balance>1e-8).sort((a,b)=>v.strategy==="avalanche"?b.rate-a.rate||a.balance-b.balance:a.balance-b.balance||b.rate-a.rate);
        for(const d of order){const paid=Math.min(d.balance,Math.max(0,remaining));d.balance-=paid;remaining-=paid;total+=paid;}
        count++;
        if(debts.some(d=>!Number.isFinite(d.balance))) throw new Error("Balance exceeds calculation range.");
      }
      if(debts.some(d=>d.balance>1e-8)) throw new Error("Payoff exceeds 100 years. Increase the budget or review the rates.");
      return {months:count,interest,total,starting};
    },
    currency(v) {
      const amount=money(v.amount), rate=number(v.rate,"Exchange rate",Number.MIN_VALUE,Number.MAX_VALUE);
      const codes=["AED","AFN","ALL","AMD","ANG","AOA","ARS","AUD","AWG","AZN","BAM","BBD","BDT","BGN","BHD","BIF","BMD","BND","BOB","BRL","BSD","BTN","BWP","BYN","BZD","CAD","CDF","CHF","CLF","CLP","CNH","CNY","COP","CRC","CUP","CVE","CZK","DJF","DKK","DOP","DZD","EGP","ERN","ETB","EUR","FJD","FKP","FOK","GBP","GEL","GGP","GHS","GIP","GMD","GNF","GTQ","GYD","HKD","HNL","HRK","HTG","HUF","IDR","ILS","IMP","INR","IQD","IRR","ISK","JEP","JMD","JOD","JPY","KES","KGS","KHR","KID","KMF","KRW","KWD","KYD","KZT","LAK","LBP","LKR","LRD","LSL","LYD","MAD","MDL","MGA","MKD","MMK","MNT","MOP","MRU","MUR","MVR","MWK","MXN","MYR","MZN","NAD","NGN","NIO","NOK","NPR","NZD","OMR","PAB","PEN","PGK","PHP","PKR","PLN","PYG","QAR","RON","RSD","RUB","RWF","SAR","SBD","SCR","SDG","SEK","SGD","SHP","SLE","SLL","SOS","SRD","SSP","STN","SYP","SZL","THB","TJS","TMT","TND","TOP","TRY","TTD","TVD","TWD","TZS","UAH","UGX","USD","UYU","UZS","VES","VND","VUV","WST","XAF","XCD","XCG","XDR","XOF","XPF","YER","ZAR","ZMW","ZWG","ZWL"];
      if(!codes.includes(v.from)||!codes.includes(v.to)) throw new Error("Select valid currencies.");
      if(v.from===v.to && rate!==1) throw new Error("Use a rate of 1 for the same currency.");
      if(!Number.isFinite(amount*rate)) throw new Error("The converted amount is too large.");
      const fee=percent(v.fee,"Exchange fee"), formatter=new Intl.NumberFormat("en-US",{style:"currency",currency:v.to});
      return {converted:formatter.format(amount*rate*(1-fee)),gross:formatter.format(amount*rate),feeAmount:formatter.format(amount*rate*fee)};
    },
    gpa(v) {
      let credits=0, points=0;
      for(let i=1;i<=6;i++){
        const credit=number(v["credits"+i],"Course credits",0,30), grade=number(Number(v["grade"+i]),"Grade points",0,4);
        credits+=credit;points+=credit*grade;
      }
      if(!credits) throw new Error("Enter credits for at least one course.");
      return {gpa:points/credits,credits,points};
    },
    autoLoan(v) {
      const price=money(v.price), down=number(v.down,"Down payment",0,price);
      const trade=number(v.trade,"Net trade-in credit",0,price-down);
      const principal=price-down-trade, rate=percent(v.apr,"Annual interest rate")/12;
      const n=number(v.months,"Loan term",1,1200,true), monthly=payment(principal,rate,n);
      const total=monthly*n;
      return {monthly,principal,interest:Math.max(0,total-principal),total};
    },
    dti(v) {
      const income=positive(v.inc,"Gross monthly income"), housing=money(v.housing);
      const debt=housing+money(v.loans)+money(v.other);
      return {back:debt/income*100,front:housing/income*100,debt};
    },
    cd(v) {
      const principal=money(v.dep), apy=percent(v.apy,"Annual percentage yield");
      const term=number(v.months,"Term",1,1200,true), balance=principal*Math.pow(1+apy,term/12);
      return {balance,interest:balance-principal};
    },
    rentBuy(v) {
      const rent=money(v.rent), increase=number(v.rinc,"Annual rent increase",-99,100);
      const years=number(v.yrs,"Years",1,100,true), monthly=add(decimal(money(v.mort)),decimal(money(v.maint)));
      const rate=decimal(increase), factor=add(decimal(1),{n:rate.n,s:rate.s+2});
      let rentTotal=decimal(0), annual=multiply(decimal(rent),decimal(12));
      for(let i=0;i<years;i++){rentTotal=add(rentTotal,annual);annual=multiply(annual,factor);}
      const rentCents=cents(rentTotal),buyCents=cents(multiply(monthly,decimal(years*12)));
      return {rentTotal:moneyFromCents(rentCents),buyTotal:moneyFromCents(buyCents),difference:moneyFromCents(rentCents>=buyCents?rentCents-buyCents:buyCents-rentCents),
        lower:rentCents===buyCents?"Equal cash outflow":rentCents<buyCents?"Renting":"Buying"};
    },
    inflation(v) {
      const amount=money(v.amt), rate=number(v.rate,"Annual inflation",-99,100)/100;
      const years=number(v.yrs,"Years",0,100), factor=Math.pow(1+rate,years);
      return {purchasing:amount/factor,future:amount*factor};
    },
    fees(v) {
      const amount=cents(decimal(money(v.amt))),rate=number(v.pct,"Percentage fee",0,99.99),fixed=cents(decimal(money(v.fix)));
      const feeFor = gross => percentageCents(gross,rate)+fixed;
      const fee=feeFor(amount), p=decimal(rate), denominator=pow10(p.s)*100n;
      // The rounded net is monotone. Find the smallest whole-cent gross charge
      // that actually covers the desired net under this example rounding rule.
      const remaining=denominator-p.n;
      let lo=amount,hi=((amount+fixed)*denominator+remaining-1n)/remaining;
      while(lo<hi){
        const mid=(lo+hi)/2n;
        if(mid-feeFor(mid)>=amount)hi=mid;else lo=mid+1n;
      }
      return {net:moneyFromCents(amount-fee),fee:moneyFromCents(fee),charge:moneyFromCents(lo)};
    },
    roi(v) {
      const invested=positive(v.inv,"Amount invested"), returned=money(v.ret);
      const years=number(v.yrs,"Investment length",0.01,100);
      const profit=returned-invested, annualized=Math.expm1(Math.log(returned/invested)/years)*100;
      return {roi:profit/invested*100,profit,annualized};
    },
    commission(v) {
      const earned=money(v.sales)*percent(v.rate,"Commission rate"), base=money(v.base);
      return {total:earned+base,earned,base};
    },
    fuel(v) {
      const dist=money(v.dist), mpg=positive(v.mpg,"Miles per gallon"), price=money(v.price);
      const metric=v.units==="metric";
      const gallons=metric?dist*mpg/100:dist/mpg, cost=gallons*price;
      const driverMode=v.earnings !== undefined && v.earnings !== null;
      const earnings=money(v.earnings ?? 0), other=money(v.otherCosts ?? 0);
      const hours=number(v.workHours ?? 0,"Working hours",0,1e6);
      const totalCosts=cost+other, net=earnings-totalCosts;
      return {cost,gallons,costPerMile:metric?price*mpg/100:price/mpg,driverMode,earnings,other,totalCosts,net,
        netPerMile:dist>0?net/dist:null,netPerHour:hours>0?net/hours:null};
    },
    electricity(v) {
      const watts=money(v.watts), hours=number(v.hrs,"Hours per day",0,24), rate=money(v.rate);
      const kwh=watts*hours/1000, daily=kwh*rate;
      return {monthly:daily*30,daily,kwh,yearly:daily*365};
    },
    finalGrade(v) {
      const current=decimal(number(v.curr,"Current grade",0,100)),desired=decimal(number(v.want,"Desired grade",0,100));
      const weight=decimal(number(v.wt,"Exam weight",0.01,100));
      const numerator=subtract(multiply(desired,decimal(100)),multiply(current,subtract(decimal(100),weight)));
      // A displayed minimum score must not round below the score actually needed.
      const required=ceilRatio(multiply(numerator,decimal(100)),weight)/100;
      return {required,outcome:required>100?"Not achievable on a 0–100% exam":required===0?"Target reached even with a zero exam grade":"Achievable if required score is earned"};
    },
    tdee(v) {
      const age=number(v.age,"Age",19,78,true), weight=number(v.wt,"Weight (lb)",66,660)*0.45359237;
      const height=number(v.ht,"Height (in)",48,90)*2.54;
      if(!["m","f"].includes(v.sex)) throw new Error("Choose an equation variant.");
      const activity=Number(v.act);
      if(![1.2,1.375,1.55,1.725].includes(activity)) throw new Error("Choose an activity estimate.");
      const resting=10*weight+6.25*height-5*age+(v.sex==="m"?5:-161);
      return {maintenance:Math.round(resting*activity)};
    },
    freelance(v) {
      const net = money(v.net), expenses = money(v.expenses), tax = percent(v.tax,"Tax rate",99.99);
      const hours = positive(v.hours,"Billable hours"), weeks = number(v.weeks,"Working weeks",0.01,52);
      number(hours,"Billable hours",0.01,168);
      const gross = net/(1-tax)+expenses, totalHours = hours*weeks;
      return {hourly:gross/totalHours,gross,totalHours};
    },
    loan(v) {
      const principal = money(v.principal), r = percent(v.rate,"Annual interest rate")/12, n = months(v.years);
      const monthly = payment(principal,r,n), total = monthly*n;
      return {monthly,total,interest:Math.max(0,total-principal)};
    },
    mortgage(v) {
      const price = positive(v.price,"Home price"), down = number(v.down,"Down payment",0,price);
      const principal = price-down, r = percent(v.rate,"Annual interest rate")/12, n = months(v.years);
      const pi = payment(principal,r,n), tax = money(v.tax)/12, insurance = money(v.insurance)/12, hoa = money(v.hoa), pmi = money(v.pmi);
      return {monthly:pi+tax+insurance+hoa+pmi,pi,tax,insurance,hoa,pmi,principal,interest:Math.max(0,pi*n-principal)};
    },
    salary(v) {
      const rate = money(v.rate), hours = number(v.hours,"Hours per week",0,168), weeks = number(v.weeks,"Paid weeks",0,52);
      const overtimeHours = number(v.overtimeHours ?? 0,"Overtime hours per week",0,168);
      const multiplier = number(v.overtimeMultiplier ?? 1.5,"Overtime multiplier",1,10);
      if (hours + overtimeHours > 168) throw new Error("Regular and overtime hours together cannot exceed 168 per week.");
      const overtimeWeekly = rate*overtimeHours*multiplier;
      const weekly = rate*hours + overtimeWeekly, annual = weekly*weeks;
      const taxRate = number(v.taxRate ?? 0,"Estimated tax rate",0,100)/100;
      const taxAnnual = annual*taxRate, netWeekly = weekly*(1-taxRate), netAnnual = annual-taxAnnual;
      return {annual,monthly:annual/12,biweekly:weekly*2,weekly,overtimeWeekly,overtimeAnnual:overtimeWeekly*weeks,taxAnnual,netAnnual,netMonthly:netAnnual/12,netBiweekly:netWeekly*2,netWeekly};
    },
    credit(v) {
      const principal = money(v.balance), r = percent(v.apr,"APR")/12, pay = positive(v.payment,"Monthly payment");
      if (principal === 0) return {months:0,interest:0,total:0};
      if (r===0) {
        const count=ceilRatio(decimal(principal),decimal(pay));
        if(count>1200)throw new Error("Estimated payoff exceeds 100 years at this payment. Enter a higher payment.");
        return {months:count,interest:0,total:principal};
      }
      if (pay <= principal*r) throw new Error("Payment must exceed the first month's interest (" + (principal*r).toFixed(2) + ") to reduce the balance.");
      const exact = r === 0 ? principal/pay : -Math.log1p(-principal*r/pay)/Math.log1p(r);
      if (!Number.isFinite(exact) || exact > 1200) throw new Error("Estimated payoff exceeds 100 years at this payment. Enter a higher payment.");
      let bal = principal, interest = 0, total = 0, count = 0;
      while (bal > 0.00000001 && count < 1201) {
        const charge = bal*r, paid = Math.min(pay,bal+charge);
        interest += charge; total += paid; bal = Math.max(0,bal+charge-paid); count++;
      }
      if (bal > 0.00000001) throw new Error("Payoff could not be calculated at this payment.");
      return {months:count,interest,total};
    },
    compound(v) {
      const initial = money(v.initial), monthly = money(v.monthly), r = number(v.rate,"Annual return",-99,100)/1200;
      const n = months(v.years);
      // Contributions at the end of each month, not the beginning.
      let balance = initial;
      for (let i=0;i<n;i++) balance = balance*(1+r)+monthly;
      const contributed = initial+monthly*n;
      return {balance,contributed,growth:balance-contributed};
    },
    emergency(v) {
      const expenses=decimal(money(v.expenses)), target=multiply(decimal(number(v.months,"Months of expenses",1,24,true)),expenses);
      const remaining=subtract(target,decimal(money(v.saved))), contribution=decimal(money(v.contribution));
      return {target:decimalNumber(target),remaining:Math.max(0,decimalNumber(remaining)),months:remaining.n<=0n?0:contribution.n===0n?null:ceilRatio(remaining,contribution)};
    },
    profit(v) {
      const cost = money(v.cost), price = money(v.price), profit = price-cost;
      return {profit,margin:price === 0 ? null : profit/price*100,markup:cost === 0 ? null : profit/cost*100};
    },
    discount(v) {
      const price=cents(decimal(money(v.price))), off=number(v.discount,"Discount",0,100), rate=number(v.tax,"Sales tax",0,100);
      const saved=percentageCents(price,off),subtotal=price-saved,tax=percentageCents(subtotal,rate);
      return {total:moneyFromCents(subtotal+tax),saved:moneyFromCents(saved),subtotal:moneyFromCents(subtotal),tax:moneyFromCents(tax)};
    },
    tip(v) {
      const bill=cents(decimal(money(v.bill))),rate=number(v.tip,"Tip percentage",0,100),people=BigInt(number(v.people,"Number of people",1,10000,true));
      const tip=percentageCents(bill,rate),total=bill+tip,base=total/people;
      return {total:moneyFromCents(total),tip:moneyFromCents(tip),share:moneyFromCents(base),extra:Number(total%people),highShare:moneyFromCents(base+1n)};
    },
    bmi(v) {
      const height = number(v.feet,"Feet",0,9,true)*12+number(v.inches,"Inches",0,11.999);
      const weight = positive(v.weight,"Weight");
      if (height === 0) throw new Error("Height must be greater than zero.");
      const bmi = weight/(height*height)*703;
      return {bmi,bmiDisplay:bmiText(bmi),category:bmiRange(bmi)};
    },
    age(v) {
      const dob = date(v.birth), target = date(v.target);
      if (target < dob) throw new Error("The end date must not be before the birth date.");
      let completed = (target.getUTCFullYear()-dob.getUTCFullYear())*12+target.getUTCMonth()-dob.getUTCMonth();
      if (addMonths(dob,completed)>target) completed--;
      return {years:Math.floor(completed/12),months:completed%12,days:Math.round((target-addMonths(dob,completed))/86400000),totalDays:Math.round((target-dob)/86400000)};
    },
    percentage(v) {
      const original = positive(v.original,"Original value"), next = money(v.next);
      return {change:(next-original)/original*100,difference:next-original};
    },
    breakeven(v) {
      const fixed=decimal(money(v.fixed)),variable=decimal(money(v.variable)),price=decimal(money(v.price));
      const contribution=subtract(price,variable);
      if(contribution.n<=0n)throw new Error("Selling price must exceed variable cost per unit.");
      const units=ceilRatio(fixed,contribution);
      return {units,revenue:decimalNumber(multiply(decimal(units),price)),contribution:decimalNumber(contribution)};
    },
    savings(v) {
      const target=money(v.target),saved=money(v.saved),contribution=decimal(money(v.contribution));
      const remaining=subtract(decimal(target),decimal(saved));
      return {remaining:Math.max(0,decimalNumber(remaining)),months:remaining.n<=0n?0:contribution.n===0n?null:ceilRatio(remaining,contribution),progress:target===0?100:Math.min(100,saved/target*100)};
    },
    unitprice(v) {
      const a = money(v.priceA)/positive(v.sizeA,"Quantity A"), b = money(v.priceB)/positive(v.sizeB,"Quantity B");
      return {a,b,better:Math.abs(a-b)<1e-10?"Same unit price":a<b?"Option A":"Option B",difference:Math.abs(a-b)};
    }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = tools;
  else root.HabariCalculators = tools;
})(typeof globalThis !== "undefined" ? globalThis : this);
