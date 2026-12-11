<template>
  <section class="hero">
    <h1>Good food shouldn't go to waste.</h1>
    <p>
      Farmers and distributors share surplus and imperfect food. Food banks and
      nonprofits claim it and get it to people who need it.
    </p>
    <RouterLink to="/listings" class="button">Browse available food</RouterLink>
  </section>

  <section class="steps">
    <div class="card">
      <h2>1. Post</h2>
      <p>Growers list food that can't be sold: blemished, oddly sized, or surplus.</p>
    </div>
    <div class="card">
      <h2>2. Claim</h2>
      <p>Food banks and nonprofits find nearby listings and claim them.</p>
    </div>
    <div class="card">
      <h2>3. Pick up</h2>
      <p>The two arrange pickup directly, and good food feeds people.</p>
    </div>
  </section>
</template>

<style scoped>
.hero {
  padding: 2rem 0;
}

.hero h1 {
  font-size: 2.5rem;
  color: var(--color-primary);
}

.hero p {
  max-width: 600px;
  font-size: 1.15rem;
  color: var(--color-muted);
}

.steps {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1rem;
}

.steps h2 {
  margin-top: 0;
  color: var(--color-accent);
}
</style>
