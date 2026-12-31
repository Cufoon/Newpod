import { createRoot } from 'react-dom/client';
import Routes from './route';
import './root.scss';

const container = document.getElementById('app');
if (container) {
  const root = createRoot(container);
  root.render(<Routes />);
}
