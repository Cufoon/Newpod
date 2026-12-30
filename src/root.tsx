import { createRoot } from 'react-dom/client';
import { library } from '@fortawesome/fontawesome-svg-core';
import {
  faClock,
  faCheckCircle,
  faPauseCircle,
  faXmarkCircle,
  faCircleArrowDown,
  faSquareCheck,
  faScaleBalanced,
  faTrophy,
  faSpinner,
  faShield,
  faShieldHalved,
  faPlug
} from '@fortawesome/free-solid-svg-icons';
import { faSquare } from '@fortawesome/free-regular-svg-icons';
import Routes from './route';
import './root.scss';

library.add(
  faClock,
  faCheckCircle,
  faPauseCircle,
  faXmarkCircle,
  faCircleArrowDown,
  faSquareCheck,
  faSquare,
  faScaleBalanced,
  faTrophy,
  faSpinner,
  faShield,
  faShieldHalved,
  faPlug
);

const container = document.getElementById('app');
if (container) {
  const root = createRoot(container);
  root.render(<Routes />);
}
