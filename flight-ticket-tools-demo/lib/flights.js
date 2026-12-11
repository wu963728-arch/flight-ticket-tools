'use strict';

function dateOnly(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function shiftDate(date, days) {
  const value = new Date(date + 'T12:00:00Z');
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function validate(body, today) {
  const { origin, destination, eventDate } = body || {};
  if (!/^[A-Z]{3}$/.test(origin || '') || !/^[A-Z]{3}$/.test(destination || '') || origin === destination) {
    throw new Error('請選擇兩個不同的機場。');
  }
  if (!dateOnly(eventDate) || eventDate <= today || eventDate > shiftDate(today, 330)) {
    throw new Error('請選擇明天起、330 天內的演唱會。');
  }
  const mode = body.mode || 'auto';
  const includeCheckedBags = body.includeCheckedBags ?? false;
  if (!['auto', 'manual'].includes(mode) || typeof includeCheckedBags !== 'boolean') {
    throw new Error('日期模式或行李設定不正確。');
  }
  if (mode === 'manual') {
    if (!dateOnly(body.depart) || !dateOnly(body.back) || body.depart < today ||
        body.depart >= eventDate || body.back <= eventDate || body.back > shiftDate(today, 330) ||
        typeof body.nonStop !== 'boolean') {
      throw new Error('請設定未來的去回日期，於演出前出發、演出後返程。');
    }
    return { origin, destination, eventDate, mode, depart: body.depart, back: body.back,
      includeCheckedBags, nonStop: body.nonStop };
  }
  const before = Number(body.before);
  const after = Number(body.after);
  const flexible = Number(body.flexible);
  if (![before, after].every(n => Number.isInteger(n) && n >= 1 && n <= 7) ||
      ![0, 1].includes(flexible) || typeof body.nonStop !== 'boolean') {
    throw new Error('請設定演出前後 1 至 7 天，以及 0 或 1 天的彈性範圍。');
  }
  return { origin, destination, eventDate, before, after, flexible, mode, includeCheckedBags, nonStop: body.nonStop };
}

function datePairs(query, today) {
  if (query.mode === 'manual') return [{ depart: query.depart, back: query.back }];
  const pairs = [];
  for (let before = query.before - query.flexible; before <= query.before + query.flexible; before++) {
    for (let after = query.after - query.flexible; after <= query.after + query.flexible; after++) {
      if (before < 1 || after < 1) continue;
      const depart = shiftDate(query.eventDate, -before);
      const back = shiftDate(query.eventDate, after);
      if (depart >= today && back <= shiftDate(today, 330)) pairs.push({ depart, back });
    }
  }
  return pairs;
}

function normalizeOffer(offer, pair, query, carriers = {}) {
  const outbound = offer.itineraries?.[0]?.segments;
  const inbound = offer.itineraries?.[1]?.segments;
  const amount = Number(offer.price?.grandTotal ?? offer.price?.total);
  if (offer.itineraries?.length !== 2 || !outbound?.length || !inbound?.length ||
      !Number.isFinite(amount) || amount <= 0 || offer.price?.currency !== 'TWD') return null;

  const first = outbound[0];
  const arrival = outbound.at(-1);
  const home = inbound.at(-1);
  if (first.departure?.iataCode !== query.origin || arrival.arrival?.iataCode !== query.destination ||
      inbound[0].departure?.iataCode !== query.destination || home.arrival?.iataCode !== query.origin ||
      typeof arrival.arrival?.at !== 'string' || arrival.arrival.at.slice(0, 10) >= query.eventDate ||
      inbound[0].departure?.at?.slice(0, 10) <= query.eventDate) return null;
  if (first.departure?.at?.slice(0, 10) !== pair.depart || inbound[0].departure.at.slice(0, 10) !== pair.back) return null;
  if (query.nonStop && (outbound.length !== 1 || inbound.length !== 1)) return null;

  const fareDetails = offer.travelerPricings?.[0]?.fareDetailsBySegment || [];
  function allowance(item) {
    if (item.id == null) return { included: false, text: '托運資訊未提供' };
    const bags = fareDetails.find(detail => String(detail.segmentId) === String(item.id))?.includedCheckedBags;
    if (Number.isFinite(bags?.quantity)) return { included: bags.quantity > 0, text: bags.quantity > 0 ? bags.quantity + ' 件' : '不含托運' };
    if (Number.isFinite(bags?.weight) && typeof bags.weightUnit === 'string') return { included: bags.weight > 0, text: bags.weight + ' ' + bags.weightUnit };
    return { included: false, text: '托運資訊未提供' };
  }
  const allSegments = [...outbound, ...inbound];
  const includesCheckedBags = allSegments.every(item => allowance(item).included);
  if (query.includeCheckedBags && !includesCheckedBags) return null;
  function segment(item) {
    return {
      from: item.departure.iataCode, to: item.arrival.iataCode,
      departAt: item.departure.at, arriveAt: item.arrival.at,
      airline: carriers[item.carrierCode] || item.carrierCode,
      flight: item.carrierCode + item.number,
      baggage: allowance(item).text
    };
  }
  return {
    id: allSegments.map(item => item.carrierCode + item.number + item.departure.at).join('|'),
    includesCheckedBags,
    outboundDuration: offer.itineraries[0].duration || '', inboundDuration: offer.itineraries[1].duration || '',
    amount, currency: 'TWD', depart: pair.depart, back: pair.back,
    outbound: outbound.map(segment), inbound: inbound.map(segment),
    baggage: (offer.travelerPricings?.[0]?.fareDetailsBySegment || []).map(item => ({
      segmentId: item.segmentId,
      checked: item.includedCheckedBags || null
    }))
  };
}
module.exports = { dateOnly, shiftDate, validate, datePairs, normalizeOffer };
