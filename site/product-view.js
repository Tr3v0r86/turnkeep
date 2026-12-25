'use strict';
// Hero view switcher. Without JavaScript the first view stays visible and the buttons do nothing.
const stage = document.querySelector('[data-product-stage]');
if (stage) {
  const views = [...stage.querySelectorAll('[data-view]')];
  const buttons = [...stage.querySelectorAll('button[data-show]')];
  const caption = stage.querySelector('[data-view-caption]');
  buttons.forEach(button => {
    button.addEventListener('click', () => {
      views.forEach(view => { view.hidden = view.dataset.view !== button.dataset.show; });
      buttons.forEach(other => other.setAttribute('aria-pressed', String(other === button)));
      caption.textContent = button.dataset.caption;
    });
  });
}
