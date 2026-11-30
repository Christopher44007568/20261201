import '@fontsource-variable/manrope';
import '@fontsource-variable/noto-sans-sc';
import '@fontsource/dm-mono/400.css';
import '@fontsource/dm-mono/500.css';
import './styles.css';
import './branchline-app';

const root = document.getElementById('app');
if (root) {
  root.appendChild(document.createElement('branchline-app'));
}
