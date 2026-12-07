import assert from 'node:assert/strict';
import { geocodeQueries, pointFromPhoton } from './qs.ts';

Deno.test('a leading house number is also searched at the end of the street', () => {
  assert.deepEqual(geocodeQueries('34b Vaktanga Gorgasali st, Tbilisi, Georgia'), [
    '34b Vaktanga Gorgasali st, Tbilisi, Georgia',
    'Vaktanga Gorgasali st 34b, Tbilisi, Georgia',
    '34b Vaktanga Gorgasali street, Tbilisi, Georgia',
  ]);
  assert.deepEqual(geocodeQueries('Rustaveli st 12, Tbilisi'), [
    'Rustaveli st 12, Tbilisi',
    'Rustaveli street 12, Tbilisi',
    'Shota Rustaveli st 12, Tbilisi',
  ]);
});

Deno.test('Photon city-only hits are dropped; a Georgian house number is kept', () => {
  assert.equal(pointFromPhoton({
    properties: { countrycode: 'GE', city: 'თბილისი' },
    geometry: { coordinates: [44.816304, 41.6887424] },
  }), null);
  assert.deepEqual(pointFromPhoton({
    properties: { countrycode: 'GE', street: 'შოთა რუსთაველის გამზირი', housenumber: '12', city: 'თბილისი' },
    geometry: { coordinates: [44.7978122, 41.698506] },
  }), { lat: 41.698506, lng: 44.7978122 });
  assert.equal(pointFromPhoton({
    properties: { countrycode: 'DE', street: 'Rustaveli', housenumber: '12' },
    geometry: { coordinates: [13.4, 52.5] },
  }), null);
});
