import { createApp } from 'vue';
import App from './App.vue';
import { router } from './router';
import './styles.css';

// Put our Vue app inside <div id="app"> in index.html.
createApp(App).use(router).mount('#app');
