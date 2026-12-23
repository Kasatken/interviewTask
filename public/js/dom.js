export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export function setPressed(group, key) {
  for (const button of group.children) button.ariaPressed = String(button.dataset.key === key);
}

export function table({ columns, rows, footer, onSelect }) {
  if (rows.length === 0) return el('p', { className: 'muted' }, 'За выбранный период данных нет');

  const cell = (tag, column, content) => el(tag, { className: column.numeric ? 'numeric' : '' }, content);

  const bodyRow = (row) => {
    const cells = columns.map((column, index) => {
      const content = column.value(row);
      const isOpener = onSelect && index === 0;
      return cell('td', column, isOpener ? el('button', { type: 'button', className: 'link' }, content) : content);
    });
    return el('tr', onSelect ? { className: 'clickable', onclick: () => onSelect(row) } : {}, ...cells);
  };

  const node = el(
    'table',
    {},
    el('thead', {}, el('tr', {}, ...columns.map((column) => cell('th', column, column.title)))),
    el('tbody', {}, ...rows.map(bodyRow)),
  );
  if (footer) {
    const cells = columns.map((column, index) => cell('td', column, index === 0 ? 'Итого' : (column.total?.(footer) ?? '')));
    node.append(el('tfoot', {}, el('tr', {}, ...cells)));
  }
  return node;
}
