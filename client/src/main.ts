import { createApp } from 'vue';
import App from './App.vue';
import { router } from './router';
import { loadCurrentUser } from './auth';
import './styles.css';

// Find out who is logged in before showing anything,
// so the header doesn't flash "Log in" for logged-in users.
await loadCurrentUser();

// Put our Vue app inside <div id="app"> in index.html.
createApp(App).use(router).mount('#app');
