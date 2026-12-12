import { createRouter, createWebHistory } from 'vue-router';
import HomeView from './views/HomeView.vue';
import ListingsView from './views/ListingsView.vue';
import LoginView from './views/LoginView.vue';
import RegisterView from './views/RegisterView.vue';
import NotFoundView from './views/NotFoundView.vue';
import ProfileView from './views/ProfileView.vue';
import { currentUser } from './auth';

export const router = createRouter({
  // Use normal-looking URLs like /listings.
  history: createWebHistory(),
  // Like Express, the first matching route wins, so the catch-all goes last.
  routes: [
    { path: '/', component: HomeView },
    { path: '/listings', component: ListingsView },
    { path: '/login', component: LoginView },
    { path: '/register', component: RegisterView },
    // meta holds extra information about a route. We use it to mark login-only pages.
    { path: '/profile', component: ProfileView, meta: { requiresLogin: true } },
    { path: '/:pathMatch(.*)*', component: NotFoundView },
  ],
});

// Runs before every page change. Returning a path sends the visitor there instead.
router.beforeEach((to) => {
  if (to.meta.requiresLogin && !currentUser.value) {
    return '/login';
  }
});
