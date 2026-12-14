import test from 'node:test';
import assert from 'node:assert/strict';
import {filterFurnitureCatalog} from './furniture_catalog_search.js';

const catalog = [
  {name:'沙發', category:'sofa'},
  {name:'單人椅', category:'chair'},
  {name:'茶几', category:'table'},
];

test('empty and whitespace queries show the complete catalog in original order', () => {
  assert.deepEqual(filterFurnitureCatalog(catalog, '').map(({index}) => index), [0, 1, 2]);
  assert.deepEqual(filterFurnitureCatalog(catalog, '　 ').map(({index}) => index), [0, 1, 2]);
});

test('Chinese names and category terms filter immediately without changing source indexes', () => {
  assert.deepEqual(filterFurnitureCatalog(catalog, '椅').map(({index}) => index), [1]);
  assert.deepEqual(filterFurnitureCatalog(catalog, 'TABLE').map(({index}) => index), [2]);
});

test('unmatched query returns an empty result', () => {
  assert.deepEqual(filterFurnitureCatalog(catalog, '床頭櫃'), []);
});
