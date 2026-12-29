import { TabEQController } from '../shared/ui-controller.js';

document.addEventListener('DOMContentLoaded', () => {
  const app = document.getElementById('app');
  new TabEQController(app, { isSidePanel: false });
});
