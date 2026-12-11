import { createRouter, createWebHistory } from 'vue-router';
import HomeView from './views/HomeView.vue';
import ListingsView from './views/ListingsView.vue';
import NotFoundView from './views/NotFoundView.vue';

export const router = createRouter({
  // Use normal-looking URLs like /listings.
  history: createWebHistory(),
  // Like Express, the first matching route wins, so the catch-all goes last.
  routes: [
    { path: '/', component: HomeView },
    { path: '/listings', component: ListingsView },
    { path: '/:pathMatch(.*)*', component: NotFoundView },
  ],
});
