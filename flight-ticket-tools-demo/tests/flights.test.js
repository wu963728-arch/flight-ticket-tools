'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { datePairs, normalizeOffer, validate } = require('../lib/flights');
const { createHandler } = require('../api/flights');
const base = { origin:'TPE', destination:'ICN', eventDate:'2027-01-01', before:1, after:1, flexible:1, nonStop:false };
const fixedNow = () => new Date('2026-12-11T00:00:00Z');
const env = { AMADEUS_CLIENT_ID:'test', AMADEUS_CLIENT_SECRET:'test', AMADEUS_ENV:'production' };

function offer(pair, arrival = pair.depart, amount = '8000') {
  const segment = (from,to,date,time,number) => ({
    departure:{iataCode:from,at:date+'T10:00:00'}, arrival:{iataCode:to,at:time+'T14:00:00'}, carrierCode:'BR',number
  });
  return { price:{grandTotal:amount,currency:'TWD'},itineraries:[
    {segments:[segment('TPE','ICN',pair.depart,arrival,'160')]},
    {segments:[segment('ICN','TPE',pair.back,pair.back,'159')]}
  ] };
}
function response(status, data) { return { ok:status===200, status, json:async()=>data }; }
async function call(handler, body=base, method='POST') {
  const res={ headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(data){this.data=data;return this;} };
  await handler({method,body,headers:{}},res);
  return res;
}
test('flexible dates cross year with no concert-day departure or return',()=>{
  const pairs=datePairs(base,'2026-12-11');
  assert.equal(pairs.length,4);
  assert.deepEqual(pairs[0],{depart:'2026-12-31',back:'2027-01-02'});
  assert(pairs.some(p=>p.depart==='2026-12-30' && p.back==='2027-01-03'));
});
test('past departures are excluded and invalid date/airport rejected',()=>{
  assert.equal(datePairs(base,'2027-01-01').length,0);
  assert.throws(()=>validate({...base,eventDate:'2027-02-30'},'2026-12-11'));
  assert.throws(()=>validate({...base,destination:'TPE'},'2026-12-11'));
});
test('arrival on concert day and wrong currency cannot appear as usable flight',()=>{
  const pair={depart:'2026-12-31',back:'2027-01-02'};
  assert.equal(normalizeOffer(offer(pair,'2027-01-01'),pair,base),null);
  const foreign=offer(pair);foreign.price.currency='USD';
  assert.equal(normalizeOffer(foreign,pair,base),null);
  assert.equal(normalizeOffer(offer(pair),pair,base).amount,8000);
});
test('missing API setup returns explicit error, with no invented offers',async()=>{
  const result=await call(createHandler({env:{},now:fixedNow}));
  assert.equal(result.code,503);
  assert.equal(result.data.code,'NOT_CONFIGURED');
  assert.equal(result.data.offers,undefined);
});
test('successful date searches sort, deduplicate, cache and label production',async()=>{
  let requests=0;
  const fetchImpl=async(url)=>{
    requests++;
    if(url.endsWith('/token')) return response(200,{access_token:'fake-token',expires_in:1800});
    const params=new URL(url).searchParams;
    const pair={depart:params.get('departureDate'),back:params.get('returnDate')};
    const price=pair.depart==='2026-12-30'?'7000':'8000';
    return response(200,{data:[offer(pair,pair.depart,price),offer(pair,pair.depart,price)]});
  };
  const handler=createHandler({env,now:fixedNow,fetchImpl});
  const result=await call(handler);
  assert.equal(result.code,200);
  assert.equal(result.data.mode,'production');
  assert.equal(result.data.offers.length,4);
  assert.equal(result.data.offers[0].amount,7000);
  assert.equal(requests,5);
  const cached=await call(handler);
  assert.equal(cached.data.cached,true);
  assert.equal(requests,5);
});
test('partial failure is distinguished from no inventory',async()=>{
  let count=0;
  const fetchImpl=async url=>{
    if(url.endsWith('/token')) return response(200,{access_token:'fake-token',expires_in:1800});
    count++;
    return count===1?response(429,{}):response(200,{data:[]});
  };
  const result=await call(createHandler({env,now:fixedNow,fetchImpl}));
  assert.equal(result.code,200);
  assert.equal(result.data.failedPairs,1);
  assert.equal(result.data.offers.length,0);
});
test('all failed requests return an upstream error',async()=>{
  const fetchImpl=async url=>url.endsWith('/token')?response(200,{access_token:'fake-token',expires_in:1800}):response(500,{});
  assert.equal((await call(createHandler({env,now:fixedNow,fetchImpl}))).code,502);
});
test('concurrent identical searches share requests',async()=>{
  let count=0;
  const fetchImpl=async url=>{
    count++;
    await new Promise(resolve=>setTimeout(resolve,5));
    return url.endsWith('/token')?response(200,{access_token:'fake-token',expires_in:1800}):response(200,{data:[]});
  };
  const handler=createHandler({env,now:fixedNow,fetchImpl});
  const results=await Promise.all([call(handler),call(handler)]);
  assert(results.every(result=>result.code===200));
  assert.equal(count,5);
});
test('wrong method rejected before network request',async()=>{
  const result=await call(createHandler({env:{}}),base,'GET');
  assert.equal(result.code,405);
});

test('manual dates preserve chosen trip and cannot overlap concert', () => {
  const query = validate({ ...base, mode:'manual', depart:'2026-12-28', back:'2027-01-04' },'2026-12-11');
  assert.deepEqual(datePairs(query,'2026-12-11'),[{ depart:'2026-12-28', back:'2027-01-04' }]);
  assert.throws(() => validate({ ...base, mode:'manual', depart:'2027-01-01', back:'2027-01-04' },'2026-12-11'));
});

test('baggage filter requires allowance on every segment of both journeys', () => {
  const pair={ depart:'2026-12-31', back:'2027-01-02' };
  const data=offer(pair);
  data.itineraries[0].segments[0].id='1';
  data.itineraries[1].segments[0].id='2';
  data.itineraries[0].duration='PT4H';
  data.travelerPricings=[{ fareDetailsBySegment:[
    { segmentId:'1', includedCheckedBags:{ quantity:1 } },
    { segmentId:'2', includedCheckedBags:{ weight:23, weightUnit:'KG' } }
  ] }];
  const query={ ...base, includeCheckedBags:true };
  const normalized=normalizeOffer(data,pair,query);
  assert.equal(normalized.includesCheckedBags,true);
  assert.equal(normalized.outboundDuration,'PT4H');
  assert.equal(normalized.inbound[0].baggage,'23 KG');
  data.travelerPricings[0].fareDetailsBySegment[1].includedCheckedBags={quantity:0};
  assert.equal(normalizeOffer(data,pair,query),null);
  assert.equal(normalizeOffer(data,pair,base).includesCheckedBags,false);
  data.travelerPricings[0].fareDetailsBySegment.pop();
  assert.equal(normalizeOffer(data,pair,query),null);
});

test('baggage filter is applied before cheapest fare deduplication', async () => {
  const fetchImpl=async url=>{
    if(url.endsWith('/token'))return response(200,{access_token:'fake-token',expires_in:1800});
    const params=new URL(url).searchParams;
    const pair={ depart:params.get('departureDate'), back:params.get('returnDate') };
    const cheap=offer(pair,pair.depart,'7000');
    const included=offer(pair,pair.depart,'8200');
    for(const item of [cheap,included]){
      item.itineraries[0].segments[0].id='1';item.itineraries[1].segments[0].id='2';
    }
    included.travelerPricings=[{fareDetailsBySegment:[
      {segmentId:'1',includedCheckedBags:{quantity:1}},
      {segmentId:'2',includedCheckedBags:{quantity:1}}
    ]}];
    return response(200,{data:[cheap,included]});
  };
  const handler=createHandler({env,now:fixedNow,fetchImpl});
  const checked=await call(handler,{...base,includeCheckedBags:true});
  assert.equal(checked.data.offers[0].amount,8200);
  const lowest=await call(handler,base);
  assert.equal(lowest.data.offers[0].amount,7000);
});
