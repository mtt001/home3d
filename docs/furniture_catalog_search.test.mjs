import test from 'node:test';
import assert from 'node:assert/strict';
import {filterFurnitureCatalog, connectFurnitureCatalogSearch} from './furniture_catalog_search.js';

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

test('catalog presentation color is not included in the placed furniture template', () => {
  const listeners = {};
  const list = {innerHTML:'', addEventListener:(type, callback) => {listeners[type] = callback;}};
  const input = {value:'', addEventListener:(type, callback) => {listeners[`input:${type}`] = callback;}};
  const clearButton = {hidden:false, addEventListener:() => {}};
  const count = {textContent:''}, empty = {hidden:true};
  let selected;
  connectFurnitureCatalogSearch({catalog:[{name:'活動層櫃', category:'storage', w:58, d:45, h:92, color:'#a1887f'}], input, clearButton, count, empty, list, onSelect:item => {selected = item;}});
  listeners.click({target:{closest:() => ({dataset:{i:'0'}})}});
  assert.deepEqual(selected, {name:'活動層櫃', category:'storage', w:58, d:45, h:92});
  assert.equal(Object.hasOwn(selected, 'color'), false);
});
