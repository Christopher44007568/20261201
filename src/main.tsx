import { render } from 'preact';
import { App } from './app';
import './styles.css';

const container = document.getElementById('app');
if (!container) throw new Error('缺少 #app 挂载节点');
render(<App />, container);
