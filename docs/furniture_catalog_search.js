export function filterFurnitureCatalog(catalog, query) {
  const needle = String(query ?? '').trim().toLocaleLowerCase();
  return catalog
    .map((item, index) => ({item, index}))
    .filter(({item}) => !needle || `${item.name} ${item.category || ''}`.toLocaleLowerCase().includes(needle));
}

export function furnitureTemplateForPlacement(item) {
  const {color, ...template} = item;
  return template;
}

export function connectFurnitureCatalogSearch({catalog, input, clearButton, count, empty, list, onSelect}) {
  const render = () => {
    const matches = filterFurnitureCatalog(catalog, input.value);
    list.innerHTML = matches.map(({item, index}) =>
      `<button type="button" data-i="${index}"><span class="sw" style="background:${item.color}"></span>${item.name}</button>`
    ).join('');
    count.textContent = `${matches.length} 件符合`;
    empty.hidden = matches.length > 0;
    clearButton.hidden = !input.value;
  };
  input.addEventListener('input', render);
  input.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape' && input.value) {
      event.preventDefault();
      input.value = '';
      render();
    }
  });
  clearButton.addEventListener('click', () => {
    input.value = '';
    render();
    input.focus({preventScroll:true});
  });
  list.addEventListener('click', event => {
    const button = event.target.closest('button[data-i]');
    if (button) onSelect(furnitureTemplateForPlacement(catalog[Number(button.dataset.i)]));
  });
  render();
}
