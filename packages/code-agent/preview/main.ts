import { createApp } from 'vue';
import App from './app.vue';
// import './style.css';
import Farris from '@farris/ui-vue';

const app = createApp(App);
app.use(Farris).mount('#app');
